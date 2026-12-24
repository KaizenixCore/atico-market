import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { completeCartWorkflow, capturePaymentWorkflow } from "@medusajs/core-flows";
import { Modules } from "@medusajs/framework/utils";
import { getStorefrontUrl } from "../../../../lib/public-urls";
import { ZarinpalPersist, ZARINPAL_PERSIST_KEY, verifiedPaymentSession, paymentBinding } from "../../../../lib/zarinpal-persist";

// PROD-HOTFIX-1/P1 — storefront origin for the verify redirect is a single
// env-sourced value (never a request host, never a hardcoded localhost).
const STOREFRONT_BASE = getStorefrontUrl();

// ─── Shared authority map (populated by POST /store/payment/zarinpal) ────
if (!(global as any).__zarinpalAuthorityMap) {
  (global as any).__zarinpalAuthorityMap = new Map<string, { cart_id: string; amount: number; amount_rial?: number; currency: string }>();
}
const authorityMap = (global as any).__zarinpalAuthorityMap;

/**
 * Read Zarinpal config from Store Metadata via Medusa query
 */
async function getZarinpalConfig(req: MedusaRequest) {
  const query = req.scope.resolve("query");
  const { data: storeResult } = await query.graph({
    entity: "store",
    fields: ["id", "metadata"],
  });
  const store = storeResult?.[0];
  const metadata: Record<string, any> =
    store?.metadata && typeof store.metadata === "object" ? store.metadata : {};
  const paymentSettings = metadata.payment_settings as Record<string, any> | undefined;
  return paymentSettings?.zarinpal?.config as Record<string, any> | undefined;
}

/**
 * GET /payment/zarinpal/verify
 *
 * Public endpoint — no auth, no publishable key needed.
 * Step 2 & 3: Zarinpal callback → Verify payment → Complete cart → Order
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const { Authority, Status } = req.query as {
      Authority?: string;
      Status?: string;
    };

    // Gateway authorities are opaque identifiers. Reject malformed query input
    // before using it in lookups or redirects.
    if (typeof Authority !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(Authority)) {
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=authority_invalid`);
      return;
    }


    if (!Authority) {
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=authority_missing`);
      return;
    }

    if (Status === "NOK") {
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=payment_cancelled&authority=${encodeURIComponent(Authority)}`);
      return;
    }

    if (Status !== "OK") {
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=unknown&authority=${encodeURIComponent(Authority)}`);
      return;
    }

    // ── 1. Lookup authority → cart_id, amount ────────────────────────
    let record = authorityMap?.get(Authority);

    // Fallback 2 (PROD-HOTFIX-1/B3): the payment_session persists the
    // authority→cart mapping (see /store/zarinpal/payment-session +
    // /store/payment/zarinpal). If the in-memory authorityMap was lost on a
    // process restart, rebuild the record from the payment_session whose
    // persisted authority EXACTLY equals this Authority. We must match on
    // authority — matching on "first/nearest row" would silently complete the
    // WRONG customer's order (worse than the original loud failure). If nothing
    // matches, leave record undefined and let the loud amount_not_found happen.
    if (!record && Authority) {
      try {
        const query = req.scope.resolve("query");
        const { data: sessions } = await query.graph({
          entity: "payment_session",
          fields: ["id", "provider_id", "data"],
          filters: {
            provider_id: "pp_zarinpal_zarinpal",
            status: "pending",
          },
        });
        const match = (sessions || []).find((s: any) => {
          const zp = s?.data?.[ZARINPAL_PERSIST_KEY];
          return zp?.authority === Authority && zp.binding === paymentBinding(s.id, zp);
        }) as any;
        if (match?.data?.[ZARINPAL_PERSIST_KEY]) {
          const zp = match.data[ZARINPAL_PERSIST_KEY] as ZarinpalPersist;
          record = {
            cart_id: zp.cart_id,
            // gateway_amount (Toman) is what we send to the gateway verify call.
            amount: zp.gateway_amount,
            amount_rial: zp.amount_rial,
            currency: "IRT",
          };
          console.log("[Zarinpal Verify] restored record from payment_session (restart-survivor) cart_id=", zp.cart_id, "gateway_amount=", zp.gateway_amount);
        }
      } catch (sessionError) {
        console.warn("[Zarinpal Verify] payment_session restore failed:", sessionError);
      }
    }

    if (!record) {
      console.log("[Zarinpal Verify] amount not found for authority=", Authority);
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=amount_not_found&authority=${encodeURIComponent(Authority)}`);
      return;
    }

    const { cart_id } = record;
    console.log("[Zarinpal Verify] found cart_id=", cart_id);

    // ── 2. Get Zarinpal config ──────────────────────────────────────
    const config = await getZarinpalConfig(req);
    if (!config?.merchant_id) {
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=merchant_not_configured&authority=${encodeURIComponent(Authority)}`);
      return;
    }

    // ── 3. Verify payment with Zarinpal API ─────────────────────────
    const sandbox = config.sandbox === true;
    const baseApiUrl = sandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";

    const verifyRes = await fetch(`${baseApiUrl}/pg/v4/payment/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant_id: config.merchant_id,
        amount: record.amount,
        authority: Authority,
      }),
    });

    if (!verifyRes.ok) {
      console.error("[Zarinpal] Verify HTTP failed with status", verifyRes.status);
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=verify_request_failed&authority=${encodeURIComponent(Authority)}`);
      return;
    }

    const verifyData = await verifyRes.json();
    const verifyCode = verifyData.data?.code;
    const refId = verifyData.data?.ref_id;
    const cardPan = verifyData.data?.card_pan || "";

    console.log("[Zarinpal Verify] zarinpal verify code=", verifyCode, "ref_id=", refId);

    if (verifyCode === 100 || verifyCode === 101) {
      console.log(`[Zarinpal] Verify SUCCESS: authority=${Authority} ref_id=${refId} code=${verifyCode}`);

      // ── G53-S1: idempotency guard (double-callback / retry) ──────────
      // اگر این authority قبلاً پردازش شده (session دیگر pending نیست) —
      // یعنی سفارش قبلاً paid شده یا زرین‌پال کد 101 برگردانده — workflow و
      // رویدادها (شامل پیامک) دوباره اجرا نمی‌شوند؛ فقط redirect به موفقیت.
      // (بجز حالت crash-recovery: session هنوز pending است → جریان عادی ادامه.)
      let alreadyProcessed = false;
      try {
        const query = req.scope.resolve("query");
        const { data: sessions } = await query.graph({
          entity: "payment_session",
          fields: ["id", "status", "data"],
          filters: { provider_id: "pp_zarinpal_zarinpal" },
        });
        const matched = (sessions || []).find((s: any) => {
          const zp = (s as any)?.data?.[ZARINPAL_PERSIST_KEY];
          return (zp && zp.authority === Authority) || ((s as any)?.data?.authority === Authority);
        });
        // status غیر pending = قبلاً authorize/capture شده
        if (matched?.status === "authorized" && (matched.data as any)?.authority === Authority) {
          const { data: payments } = await query.graph({entity:"payment", fields:["id","captures.id"], filters:{payment_session_id:matched.id}})
          alreadyProcessed = Boolean((payments?.[0] as any)?.captures?.length)
        }
      } catch (idemErr: any) {
        console.warn("[Zarinpal Verify] idempotency check failed — proceeding:", idemErr?.message || idemErr);
      }

      if (alreadyProcessed) {
        console.log(`[Zarinpal Verify] IDEMPOTENT: authority=${Authority} already processed — no re-run, redirecting to success`);
        const idemRedirect = `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=success&authority=${encodeURIComponent(Authority)}&ref_id=${encodeURIComponent(String(refId || ""))}&card_pan=${encodeURIComponent(cardPan || "")}`;
        res.redirect(302, idemRedirect);
        return;
      }

      // ── 4. Get amount from payment_collection (source of truth for Medusa) ──
      let cartTotal = record.amount_rial ?? record.amount;
      let paymentCollectionId: string | null = null;
      try {
        const query = req.scope.resolve("query");
        const { data: cartInfo } = await query.graph({
          entity: "cart",
          fields: [
            "id",
            "payment_collection.id",
            "payment_collection.amount",
            "payment_collection.currency_code",
          ],
          filters: { id: cart_id },
        });
        const ci = cartInfo?.[0] as any;
        paymentCollectionId = ci?.payment_collection?.id;
        if (ci?.payment_collection?.amount) {
          cartTotal = ci.payment_collection.amount;
        }
        console.log("[Verify Pre-Complete] payment_collection:", paymentCollectionId);
        console.log("[Verify Pre-Complete] cartTotal for verify:", cartTotal);
      } catch (e) {
        console.warn("[Zarinpal Verify] Could not get payment_collection amount:", e);
      }

      // ── 5. Authorize the Zarinpal payment session BEFORE completing cart ──
      // In Medusa v2, completeCartWorkflow calls authorizePaymentSessionStep internally,
      // but it only authorizes sessions that are in "pending" status. However, the
      // workflow picks the first authorized session to create the Payment entity.
      // We must explicitly authorize the correct Zarinpal session first, so that
      // the Payment entity is created with the correct non-zero amount.
      let selectedSessionId: string | null = null;
      let selectedSessionAmount = 0;
      let authorizedPaymentId: string | null = null;
      try {
        const paymentModuleService = req.scope.resolve(Modules.PAYMENT);
        const query = req.scope.resolve("query");

        // Query the CART's payment_collections (before order completion)
        const { data: cartInfo } = await query.graph({
          entity: "cart",
          fields: [
            "id",
            "payment_collection.id",
            "payment_collection.amount",
            "payment_collection.currency_code",
            "payment_collection.payment_sessions.id",
            "payment_collection.payment_sessions.provider_id",
            "payment_collection.payment_sessions.status",
            "payment_collection.payment_sessions.amount",
            "payment_collection.payment_sessions.data",
            "total",
          ],
          filters: { id: cart_id },
        });
        const ci = cartInfo?.[0] as any;
        const pc = ci?.payment_collection;

        if (pc) {
          console.log("[Zarinpal Verify] cart payment_collection:", pc.id, "status:", pc.status, "amount:", pc.amount);

          // Log ALL payment sessions
          if (pc.payment_sessions) {
            console.log("[Zarinpal Verify] all payment_sessions on cart:");
          }

          // Select the best Zarinpal session (non-zero amount preferred)
          const zarinpalSession = pc.payment_sessions?.find((s: any) => {
            const mapped = s.data?.[ZARINPAL_PERSIST_KEY]
            return s.provider_id === "pp_zarinpal_zarinpal" && mapped?.authority === Authority &&
              mapped.binding === paymentBinding(s.id, mapped)
          })
          if (!zarinpalSession || Number(pc.amount) !== Number(record.amount_rial) ||
              Number(zarinpalSession.amount) !== Number(record.amount_rial) || Number(ci.total) !== Number(record.amount_rial)) {
            throw new Error("Payment session or cart amount changed")
          }

          if (zarinpalSession) {
            const sessionAmount = zarinpalSession.amount || pc.amount || cartTotal;
            console.log("[Zarinpal Verify] selected payment_session:", zarinpalSession.id, "status:", zarinpalSession.status, "provider_id:", zarinpalSession.provider_id, "amount:", zarinpalSession.amount);

            // STRICT: If expected amount > 0 but selected session has amount <= 0, reject
            if (cartTotal > 0 && (!zarinpalSession.amount || zarinpalSession.amount <= 0)) {
              const errMsg = `Invalid Zarinpal payment selection: selected zero-amount session (${zarinpalSession.id}) while expected amount is ${cartTotal}`;
              console.error(`[Zarinpal Verify] ${errMsg}`);
              throw new Error(errMsg);
            }

            // Update payment session data with ref_id
            await paymentModuleService.updatePaymentSession({
              id: zarinpalSession.id,
              currency_code: pc.currency_code || record.currency,
              amount: sessionAmount,
              data: {
                ...zarinpalSession.data,
                ref_id: refId,
                authority: Authority,
                card_pan: cardPan,
                verified_at: new Date().toISOString(),
              },
            });
            console.log("[Zarinpal Verify] Payment session updated with ref_id:", refId);

            // ⭐ CRITICAL: Authorize the Zarinpal payment session NOW, before completeCartWorkflow
            // This creates the Payment entity with the correct non-zero amount.
            // Without this, completeCartWorkflow will only find the zero-amount pp_system_default
            // session as authorized, and create a zero-amount Payment.
            console.log(`[Zarinpal Verify] authorizing payment session: ${zarinpalSession.id}`);
            const authorizedPayment = await verifiedPaymentSession.run(zarinpalSession.id, () => paymentModuleService.authorizePaymentSession(
              zarinpalSession.id,
              {
                ref_id: refId,
                authority: Authority,
                verified_at: new Date().toISOString(),
              }
            ));
            console.log(`[Zarinpal Verify] payment session authorized successfully, payment created: ${authorizedPayment?.id} amount=${authorizedPayment?.amount}`);
            
            selectedSessionId = zarinpalSession.id;
            selectedSessionAmount = sessionAmount;
            authorizedPaymentId = authorizedPayment?.id || null;
          } else {
            console.log("[Zarinpal Verify] No zarinpal payment session found to authorize");
          }
        } else {
          throw new Error("Missing cart payment collection");
        }
      } catch (authError: any) {
        console.error("[Zarinpal Verify] Error authorizing payment session:", authError?.message || authError);
        throw authError;
      }

      // ── 6. DELETE stray payment sessions (pp_system_default) before completing cart ──
      // This prevents a zero-amount Payment from being created by completeCartWorkflow
      try {
        const paymentModuleService = req.scope.resolve(Modules.PAYMENT);
        const query = req.scope.resolve("query");

        const { data: cartInfo } = await query.graph({
          entity: "cart",
          fields: [
            "id",
            "payment_collection.id",
            "payment_collection.payment_sessions.id",
            "payment_collection.payment_sessions.provider_id",
            "payment_collection.payment_sessions.status",
            "payment_collection.payment_sessions.amount",
          ],
          filters: { id: cart_id },
        });
        const ci = cartInfo?.[0] as any;
        const pc = ci?.payment_collection;

        if (pc?.payment_sessions) {
          for (const s of pc.payment_sessions) {
            // Delete any session that is NOT the selected Zarinpal session
            if (s.provider_id !== "pp_zarinpal_zarinpal" && s.id !== selectedSessionId) {
              console.log(`[Zarinpal Verify] Deleting stray payment session: ${s.id} provider=${s.provider_id} amount=${s.amount}`);
              try {
                await paymentModuleService.deletePaymentSession(s.id);
                console.log(`[Zarinpal Verify] Deleted payment session: ${s.id}`);
              } catch (delErr: any) {
                console.warn(`[Zarinpal Verify] Could not delete session ${s.id}: ${delErr?.message || delErr}`);
              }
            }
          }
        }
      } catch (cleanupError: any) {
        console.warn("[Zarinpal Verify] Error cleaning up payment sessions:", cleanupError?.message || cleanupError);
      }

      // ── 7. Complete cart → order using Medusa v2 workflow ─────────
      let orderId = "";
      try {
        const { result } = await completeCartWorkflow(req.scope).run({
          input: { id: cart_id },
        });
        orderId = result?.id || "";
        console.log(`[Zarinpal Verify] order completed order_id=${orderId} cart=${cart_id}`);
      } catch (completeError: any) {
        throw completeError;
      }

      // ── 8. Capture payment using capturePaymentWorkflow ──────────
      try {
        const query = req.scope.resolve("query");
        const { data: orderWithPayments } = await query.graph({
          entity: "order",
          fields: [
            "id",
            "payment_collections.id",
            "payment_collections.status",
            "payment_collections.amount",
            "payment_collections.payments.id",
            "payment_collections.payments.amount",
            "payment_collections.payments.status",
            "payment_collections.payments.data",
          ],
          filters: { id: orderId },
        });
        const orderData = orderWithPayments?.[0] as any;
        const payments = orderData?.payment_collections?.[0]?.payments;

        if (payments && payments.length > 0) {
          // Use selectBestZarinpalPayment to find the correct payment for capture
          const targetPayment = payments.find((p: any) => p.id === authorizedPaymentId && Number(p.amount) === Number(record.amount_rial));
          if (!targetPayment) throw new Error("Verified payment missing from order");
          const paymentId = targetPayment.id;
          const paymentAmount = targetPayment.amount;
          console.log("[Zarinpal Verify] Attempting to capture payment:", paymentId, "amount:", paymentAmount);

          // STRICT: If expected amount > 0 but selected payment has amount <= 0, throw hard error
          if (cartTotal > 0 && (!paymentAmount || paymentAmount <= 0)) {
            throw new Error(`Invalid payment selected for capture: found amount=0 while expected=${cartTotal}. Payment id=${paymentId}`);
          }

          try {
            await capturePaymentWorkflow(req.scope).run({
              input: { payment_id: paymentId },
            });
            console.log("[Zarinpal Verify] capture result: success amount=", paymentAmount);
          } catch (captureErr: any) {
            throw captureErr;
          }
        } else {
          throw new Error("Missing order payment");
        }
      } catch (capError: any) {
        throw capError;
      }

      // ── 9. Log final order status after capture ──────────────────
      try {
        const query = req.scope.resolve("query");
        const { data: finalOrderInfo } = await query.graph({
          entity: "order",
          fields: [
            "id",
            "payment_status",
            "fulfillment_status",
            "payment_collections.id",
            "payment_collections.status",
            "payment_collections.amount",
            "payment_collections.payments.id",
            "payment_collections.payments.status",
            "payment_collections.payments.amount",
            "payment_collections.payments.captures.id",
            "payment_collections.payments.captures.amount",
          ],
          filters: { id: orderId },
        });
        const foi = finalOrderInfo?.[0] as any;
        console.log("[Zarinpal Verify] FINAL order payment_status=", foi?.payment_status);
        if (foi?.payment_collections) {
          for (const pc of foi.payment_collections) {
            console.log("[Zarinpal Verify] payment_collection after capture:", pc.id, "status:", pc.status, "amount:", pc.amount);
            if (pc.payments) {
              for (const p of pc.payments) {
                console.log("[Zarinpal Verify] payments after capture:", p.id, "status:", p.status, "amount:", p.amount);
                if (p.captures) {
                  for (const c of p.captures) {
                    console.log("[Zarinpal Verify] captures after capture:", c.id, "amount:", c.amount);
                  }
                }
              }
            }
          }
        }

        const pc = foi?.payment_collections?.[0];
        const payment = pc?.payments?.[0];
        const capture = payment?.captures?.[0];
        
        const hasCaptured = foi?.payment_collections?.some(
          (p: any) => p.status === "captured" || p.status === "paid"
        ) || foi?.payment_collections?.some((p: any) =>
          p.payments?.some((pay: any) => pay.captures?.length > 0 || pay.status === "captured")
        );
        
        console.log("[Zarinpal Verify Validation] order_total:", record.amount);
        console.log("[Zarinpal Verify Validation] payment_collection.amount:", pc?.amount);
        console.log("[Zarinpal Verify Validation] payment_collection.status:", pc?.status);
        console.log("[Zarinpal Verify Validation] selected_payment.amount:", payment?.amount);
        console.log("[Zarinpal Verify Validation] capture.amount:", capture?.amount);
        console.log("[Zarinpal Verify Validation] display_payment_status:", hasCaptured ? "paid" : "awaiting");
        console.log("[Zarinpal Verify Validation] display_payment_method:", "zarinpal");
        console.log("[Zarinpal Verify Validation] display_order_status:", hasCaptured ? "confirmed" : "pending");
      } catch (e) {
        console.warn("[Zarinpal Verify] Could not log final order info:", e);
      }
      // ── 10. ✅ FINAL metadata update — AFTER capture succeeds & validation computes correct values
      // This is the ONLY metadata write that matters. Previous writes (if any) are overwritten.
      try {
        const orderModuleService = req.scope.resolve(Modules.ORDER);

        // Re-fetch latest order with payments to get actual captured amount
        const query = req.scope.resolve("query");
        const { data: freshOrder } = await query.graph({
          entity: "order",
          fields: [
            "id",
            "payment_collections.id",
            "payment_collections.status",
            "payment_collections.payments.id",
            "payment_collections.payments.amount",
            "payment_collections.payments.status",
            "payment_collections.payments.captures.id",
            "payment_collections.payments.captures.amount",
          ],
          filters: { id: orderId },
        });
        const fOrder = freshOrder?.[0] as any;
        const fPc = fOrder?.payment_collections?.[0];
        const fPayment = fPc?.payments?.[0];
        const fCapture = fPayment?.captures?.[0];

        const hasCapturedFinal = fPc?.status === "captured" || fPc?.status === "paid" ||
          fPayment?.captures?.length > 0 || fPayment?.status === "captured";

        // Use the actual captured/paid amount — prefer capture.amount, fallback to payment.amount
        const actualAmount = fCapture?.amount || fPayment?.amount || cartTotal;

        await orderModuleService.updateOrders([{
          id: orderId,
          metadata: {
            zarinpal: {
              authority: Authority,
              ref_id: refId,
              card_pan: cardPan,
              verified_at: new Date().toISOString(),
              status: hasCapturedFinal ? "paid" : "awaiting",
            },
            payment_method: "zarinpal",
            display_status: hasCapturedFinal ? "confirmed" : "pending",
            display_payment_status: hasCapturedFinal ? "paid" : "awaiting",
            display_payment_method: "zarinpal",
            display_amount: actualAmount,
          },
        }]);
        console.log(`[Zarinpal Verify] ✅ FINAL order metadata updated AFTER capture — display_payment_status=${hasCapturedFinal ? "paid" : "awaiting"} display_payment_method=zarinpal display_amount=${actualAmount}`);
      } catch (omError: any) {
        console.error("[Zarinpal Verify] Error in final metadata update:", omError?.message || omError);
      }

      // ── 11. Cleanup & redirect ────────────────────────────────────
      authorityMap?.delete(Authority);

      const redirectUrl = `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=success&authority=${encodeURIComponent(Authority)}&ref_id=${encodeURIComponent(String(refId || ""))}&card_pan=${encodeURIComponent(cardPan)}${orderId ? `&order_id=${encodeURIComponent(orderId)}` : ""}`;
      console.log("[Zarinpal Verify] redirecting to:", redirectUrl);
      res.redirect(302, redirectUrl);
    } else {
      const errorCode = verifyData.data?.code || "unknown";
      res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=verify_${encodeURIComponent(String(errorCode))}&authority=${encodeURIComponent(Authority)}`);
    }
  } catch (error: any) {
    console.error("[Zarinpal] Verify error:", error?.message || error);
    res.redirect(302, `${STOREFRONT_BASE}/ir/checkout/zarinpal-result?status=failed&error=server_error`);
  }
}
