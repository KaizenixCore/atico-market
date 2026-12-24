import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { getBackendUrl } from "../../../../lib/public-urls";
import { Modules } from "@medusajs/framework/utils";
import { paymentBinding, ZARINPAL_PERSIST_KEY, mergeZarinpalPersist } from "../../../../lib/zarinpal-persist";

// ─── Shared in-memory authority → cart_id mapping ──────────────────
// This map is shared with GET /payment/zarinpal/verify via global.
// Both files live in the same Node.js process (Medusa backend).
// Zarinpal callback arrives within seconds, so in-memory is fine for dev.
// For production, replace with database/Redis.
if (!(global as any).__zarinpalAuthorityMap) {
  (global as any).__zarinpalAuthorityMap = new Map<string, { cart_id: string; amount: number; amount_rial?: number; currency: string }>();
}
const authorityMap = (global as any).__zarinpalAuthorityMap;

const ZARINPAL_ERRORS: Record<string, string> = {
  "-9": "خطای اعتبارسنجی - اطلاعات ناقص",
  "-10": "IP یا Merchant ID اشتباه است",
  "-11": "Merchant ID فعال نیست",
  "-14": "Callback URL با دامنه درگاه مغایرت دارد",
  "-15": "درگاه تعلیق شده است",
  "-50": "مبلغ Verify با مبلغ اولیه متفاوت است",
  "-51": "پرداخت ناموفق بوده",
  "-54": "Authority نامعتبر است",
  "100": "موفق",
  "101": "قبلاً Verify شده",
};

function getErrorMessage(code: string): string {
  return ZARINPAL_ERRORS[code] || `خطای ناشناخته (کد: ${code})`;
}

// ─── Mobile Number Helpers ──────────────────────────────────────────────

function toEnglishDigits(input: string): string {
  const fa = "۰۱۲۳۴۵۶۷۸۹";
  const ar = "٠١٢٣٤٥٦٧٨٩";

  return input.replace(/[۰-۹٠-٩]/g, (d) => {
    const faIndex = fa.indexOf(d);
    if (faIndex > -1) return String(faIndex);
    const arIndex = ar.indexOf(d);
    if (arIndex > -1) return String(arIndex);
    return d;
  });
}

function normalizeIranMobile(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  let phone = toEnglishDigits(String(value).trim());
  phone = phone.replace(/[\s\-()]/g, "");
  phone = phone.replace(/[^\d+]/g, "");

  if (phone.startsWith("+98")) phone = "0" + phone.slice(3);
  else if (phone.startsWith("0098")) phone = "0" + phone.slice(4);
  else if (phone.startsWith("98") && phone.length > 10) phone = "0" + phone.slice(2);
  else if (phone.length === 10 && phone.startsWith("9")) phone = "0" + phone;

  if (!/^09\d{9}$/.test(phone)) return null;
  return phone;
}

function maskMobile(mobile?: string | null): string {
  if (!mobile) return "null";
  return mobile.replace(/^(\d{4})\d{4}(\d{3})$/, "$1****$2");
}

/**
 * POST /store/payment/zarinpal
 *
 * Step 1: Create Zarinpal payment transaction
 * - Reads cart from DB via query.graph (not HTTP)
 * - Reads config from Store Metadata (not HTTP)
 * - Normalizes mobile from multiple sources (required by Zarinpal)
 * - Returns payment_url to redirect user
 *
 * ⚠️ Merchant ID never exposed to frontend
 * ⚠️ Amount read from cart in DB
 */
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = (req.body || {}) as { cart_id?: string; mobile?: string };
    const { cart_id } = body;

    if (!cart_id) {
      res.status(400).json({ success: false, message: "شناسه سبد خرید الزامی است" });
      return;
    }

    // ── 1. Read Zarinpal config from Store Metadata ──────────────────
    const query = req.scope.resolve("query");
    const { data: storeResult } = await query.graph({
      entity: "store",
      fields: ["id", "metadata"],
    });
    const store = storeResult?.[0];
    const storeMetadata: Record<string, any> =
      store?.metadata && typeof store.metadata === "object" ? store.metadata : {};
    const paymentSettings = storeMetadata.payment_settings as Record<string, any> | undefined;

    if (!paymentSettings?.zarinpal?.enabled) {
      res.status(400).json({ success: false, message: "درگاه زرین‌پال فعال نیست" });
      return;
    }

    const config = paymentSettings.zarinpal.config as Record<string, any> | undefined;
    if (!config?.merchant_id) {
      res.status(400).json({ success: false, message: "Merchant ID تنظیم نشده است" });
      return;
    }

    // ── 2. Get cart from DB ──────────────────────────────────────────
    const { data: cartResult } = await query.graph({
      entity: "cart",
      fields: [
        "id",
        "email",
        "currency_code",
        "total",
        "subtotal",
        "shipping_total",
        "discount_total",
        "metadata",
        "region.id",
        "region.currency_code",
        "items.id",
        "items.title",
        "items.quantity",
        "items.unit_price",
        "items.total",
        "shipping_address.phone",
        "shipping_address.first_name",
        "shipping_address.last_name",
        "billing_address.phone",
        "billing_address.first_name",
        "billing_address.last_name",
        "customer.id",
        "customer.email",
        "customer.first_name",
        "customer.last_name",
        "customer.phone",
        "customer.metadata",
        "shipping_methods.amount",
        "shipping_methods.name",
      ],
      filters: { id: cart_id },
    });

    const cart = cartResult?.[0];
    if (!cart) {
      res.status(404).json({ success: false, message: "سبد خرید یافت نشد" });
      return;
    }

    const c = cart as any;

    // ── 3. Calculate amount ──────────────────────────────────────────
    const rawTotal = c.total ?? c.subtotal ?? 0;
    if (!rawTotal || rawTotal <= 0) {
      res.status(400).json({ success: false, message: "مبلغ سبد خرید نامعتبر است" });
      return;
    }

    const currency = config.currency || "IRT";
    // Cart totals are stored in RIال (irr); Zarinpal v4's `amount` is in the
    // configured currency's unit (IRT = Toman). Sending the raw rial figure as
    // Toman over-charges ×10 and trips the gateway's 100,000,000 cap
    // ("The amount may not be greater than 100000000" — observed live 2026-09-07).
    // Keep BOTH figures: the gateway amount and the rial amount for order math.
    const amountRial = Math.round(rawTotal);
    const amount = currency === "IRT" ? Math.round(amountRial / 10) : amountRial;

    // ── 4. Find mobile from multiple sources ─────────────────────────
    // Try: body > shipping_address > billing_address > customer > cart metadata > customer metadata
    const mobileSources: Record<string, unknown> = {
      body: body.mobile,
      shipping: c?.shipping_address?.phone,
      billing: c?.billing_address?.phone,
      customer_phone: c?.customer?.phone,
      customer_metadata_mobile: c?.customer?.metadata?.mobile,
      customer_metadata_phone: c?.customer?.metadata?.phone,
      cart_metadata_mobile: c?.metadata?.mobile,
      cart_metadata_phone: c?.metadata?.phone,
    };

    console.log("[Zarinpal] mobile sources:", Object.fromEntries(
      Object.entries(mobileSources).map(([k, v]) => [k, v ? String(v).slice(0, 4) + "..." : "null"])
    ));

    const normalizedMobile =
      normalizeIranMobile(body.mobile) ||
      normalizeIranMobile(c?.shipping_address?.phone) ||
      normalizeIranMobile(c?.billing_address?.phone) ||
      normalizeIranMobile(c?.customer?.phone) ||
      normalizeIranMobile(c?.customer?.metadata?.mobile) ||
      normalizeIranMobile(c?.customer?.metadata?.phone) ||
      normalizeIranMobile(c?.metadata?.mobile) ||
      normalizeIranMobile(c?.metadata?.phone);

    console.log("[Zarinpal] normalized mobile:", maskMobile(normalizedMobile));

    if (!normalizedMobile) {
      res.status(400).json({
        success: false,
        message: "شماره موبایل معتبر برای اتصال به زرین‌پال یافت نشد. لطفاً شماره موبایل خود را در اطلاعات سفارش تکمیل کنید.",
      });
      return;
    }

    // ── 5. Build metadata payload ────────────────────────────────────
    const metadata: Record<string, string> = {
      mobile: normalizedMobile,
    };

    const normalizedEmail =
      typeof c?.email === "string" && c.email.includes("@")
        ? c.email
        : typeof c?.customer?.email === "string" && c.customer.email.includes("@")
          ? c.customer.email
          : "";

    if (normalizedEmail) {
      metadata.email = normalizedEmail;
    }

    // ── 6. Build and call Zarinpal API ───────────────────────────────
    const sandbox = config.sandbox === true;
    const baseApiUrl = sandbox ? "https://sandbox.zarinpal.com" : "https://payment.zarinpal.com";
    // PROD-HOTFIX-1/P1 — callback origin comes from the single env-sourced
    // backend URL. NEVER from `req.protocol`/`req.get("host")` (which can be
    // localhost when hit directly) and never from a hardcoded domain.
    const callbackUrl = `${getBackendUrl()}/payment/zarinpal/verify`;

    // ── D1 — human-readable Zarinpal payment description ──────────────
    // Order ref: cart has no display_id, so derive a short readable ref
    // from the tail of cart_id (e.g. "cart_01M9X7K2L4" → "9X7K2L4").
    const orderRef = String(cart_id).replace(/^.*_/, "").slice(-8).toUpperCase()

    // Full name: billing_address → shipping_address → customer → email.
    const billingName = [c?.billing_address?.first_name, c?.billing_address?.last_name].filter(Boolean).join(" ").trim()
    const shippingName = [c?.shipping_address?.first_name, c?.shipping_address?.last_name].filter(Boolean).join(" ").trim()
    const customerName = [c?.customer?.first_name, c?.customer?.last_name].filter(Boolean).join(" ").trim()
    const fullName = billingName || shippingName || customerName || (c?.email || "").trim()

    // Mobile: billing_address.phone → shipping_address.phone → customer.phone → body.mobile.
    const mobile = (c?.billing_address?.phone || c?.shipping_address?.phone || c?.customer?.phone || body?.mobile || "").trim()

    // Build segments, omitting any that are empty (no "undefined"/empty pipes).
    const segments = [`شماره سفارش: ${orderRef}`]
    if (fullName) segments.push(`نام پرداخت‌کننده: ${fullName}`)
    if (mobile) segments.push(`شماره موبایل: ${mobile}`)
    const description = segments.join(" | ").slice(0, 255)


    const toGatewayUnit = (rial: number) =>
      currency === "IRT" ? Math.round(rial / 10) : Math.round(rial);

    const items = (c?.items || []).map((item: any) => ({
      item_name: item.title || "محصول",
      item_amount: toGatewayUnit(item.unit_price || 0),
      item_count: item.quantity || 1,
      item_amount_sum: toGatewayUnit(item.total ?? (item.unit_price || 0) * (item.quantity || 1)),
    }));

    console.log(
      "[Zarinpal] cart_id:",
      cart_id,
      "total_rial:",
      amountRial,
      "gateway_amount:",
      amount,
      "currency:",
      currency,
      "callback_url:",
      callbackUrl
    );

    const zarinpalBody = {
      merchant_id: config.merchant_id,
      amount,
      currency,
      callback_url: callbackUrl,
      description,
      metadata: {
        ...metadata,
        order_id: cart_id,
        auto_verify: config.auto_verify ?? true,
      },
      cart_data: {
        items,
        added_costs: { transport: toGatewayUnit(c?.shipping_total ?? 0) },
        deductions: { discount: toGatewayUnit(c?.discount_total ?? 0) },
      },
    };

    const zarinpalRes = await fetch(`${baseApiUrl}/pg/v4/payment/request.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(zarinpalBody),
    });

    if (!zarinpalRes.ok) {
      const errorText = await zarinpalRes.text();
      console.error("[Zarinpal] Request failed with HTTP", zarinpalRes.status);

      // Try to parse Zarinpal error for validation errors
      let parsedError: any;
      try { parsedError = JSON.parse(errorText); } catch { parsedError = null; }

      const zarinpalCode = parsedError?.errors?.code || parsedError?.data?.code;

      if (zarinpalCode === "-9") {
        res.status(400).json({
          success: false,
          code: "-9",
          message: "اطلاعات ارسالی به زرین‌پال ناقص است: شماره موبایل معتبر نیست.",
        });
        return;
      }

      res.status(502).json({ success: false, message: "خطا در ارتباط با زرین‌پال" });
      return;
    }

    const zarinpalData = await zarinpalRes.json();

    if (zarinpalData.data?.code === 100) {
      const authority = zarinpalData.data.authority;
      const paymentUrl = `${baseApiUrl}/pg/StartPay/${authority}`;
      console.log("[Zarinpal] Payment created successfully");

      // ── Save authority → cart mapping (in-memory + cart metadata) ──
      authorityMap.set(authority, { cart_id, amount, amount_rial: amountRial, currency });

      // PROD-HOTFIX-1/B3 — persist the Authority into the payment_session so
      // the mapping survives a pm2 restart between redirect and callback.
      // updatePaymentSession reads current data via the provider and writes
      // providerData.data back, so we MERGE (never replace) to keep the
      // cart_id/amounts the session POST already stored.
      try {
        const paymentModuleService = req.scope.resolve(Modules.PAYMENT) as any;
        const sessionQuery = req.scope.resolve("query");
        // Resolve this cart's payment_collection (cart has no direct link;
        // the relation lives in cart_payment_collection).
        let paymentCollectionId: string | undefined
        try {
          const { data: links } = await sessionQuery.graph({
            entity: "cart_payment_collection",
            fields: ["payment_collection_id"],
            filters: { cart_id, deletedAt: null },
          })
          paymentCollectionId = (links?.[0] as any)?.payment_collection_id
        } catch { /* silent */ }
        if (!paymentCollectionId) throw new Error("Missing cart payment collection")
        const { data: sessions } = await sessionQuery.graph({
          entity: "payment_session",
          fields: ["id", "data"],
          filters: {
            payment_collection_id: paymentCollectionId,
            provider_id: "pp_zarinpal_zarinpal",
            status: "pending",
          },
        });
        const session = (sessions || [])[0] as any;
        if (session?.id) {
          const merged = mergeZarinpalPersist(session.data, {
            cart_id,
            gateway_amount: amount,
            amount_rial: amountRial,
            authority,
          });
          merged[ZARINPAL_PERSIST_KEY].binding = paymentBinding(session.id, merged[ZARINPAL_PERSIST_KEY])
          await paymentModuleService.updatePaymentSession({
            id: session.id,
            data: merged,
          });
          console.log(`[Zarinpal] Authority persisted to payment_session ${session.id} (restart-survivor)`);
        }
      } catch (persistErr: any) {
        // Non-fatal: the in-memory map still covers the no-restart case.
        console.warn("[Zarinpal] Could not persist authority to payment_session:", persistErr?.message || persistErr);
      }

      console.log(`[Zarinpal] Authority saved: ${authority} → cart=${cart_id} gateway_amount=${amount} amount_rial=${amountRial}`);

      res.json({
        success: true,
        authority,
        payment_url: paymentUrl,
        fee: zarinpalData.data.fee,
        message: "اتصال به درگاه با موفقیت انجام شد",
      });
    } else {
      const errorCode = String(zarinpalData.data?.code || "unknown");
      res.status(400).json({ success: false, code: errorCode, message: getErrorMessage(errorCode) });
    }
  } catch (error: any) {
    console.error("[Zarinpal] Create payment error:", error?.message || error);
    res.status(500).json({ success: false, message: "خطای داخلی سرور" });
  }
}
