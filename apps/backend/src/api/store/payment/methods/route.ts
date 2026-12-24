import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";

/**
 * GET /store/payment/methods
 *
 * Returns active payment methods for the storefront.
 * SOURCE OF TRUTH: store.metadata.payment_settings (set by admin panel)
 * NOT the payment_provider table (which may not reflect admin toggles).
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const query = req.scope.resolve("query");

    // 1. Read store metadata for payment settings (config + enabled flags)
    const { data: storeResult } = await query.graph({
      entity: "store",
      fields: ["id", "metadata"],
    });
    const store = storeResult?.[0];
    const metadata =
      store?.metadata && typeof store.metadata === "object"
        ? store.metadata
        : {};

    const paymentSettings = metadata.payment_settings as
      | Record<string, any>
      | undefined;

    // 2. Read payment_provider table for is_enabled as FALLBACK
    // (if metadata doesn't have the setting, fall back to DB)
    const { data: providers } = await query.graph({
      entity: "payment_provider",
      fields: ["id", "is_enabled"],
      context: {
        __fresh: Date.now().toString(),
      },
    });
    const providerMap = new Map<string, boolean>();
    for (const p of (providers || []) as any[]) {
      providerMap.set(p.id, p.is_enabled === true);
    }

    // 3. Build methods list
    const methods: Array<{
      id: string;
      provider_id?: string;
      title: string;
      description: string;
      enabled: boolean;
      type: string;
      mode?: string;
    }> = [];

    // Zarinpal — read enabled from metadata FIRST, fallback to payment_provider table
    const zarinpalFromMetadata = paymentSettings?.zarinpal?.enabled;
    const zarinpalFromDB = providerMap.get("pp_zarinpal_zarinpal") === true;
    const zarinpalEnabled = zarinpalFromMetadata !== undefined ? zarinpalFromMetadata === true : zarinpalFromDB;

    if (zarinpalEnabled) {
      methods.push({
        id: "zarinpal",
        provider_id: "pp_zarinpal_zarinpal",
        title: "پرداخت آنلاین زرین‌پال",
        description: "پرداخت امن با کارت‌های عضو شتاب",
        enabled: true,
        type: "online",
        mode: paymentSettings?.zarinpal?.config?.sandbox
          ? "sandbox"
          : "production",
      });
    }

    // COD — read enabled from metadata FIRST, fallback to payment_provider table
    const codFromMetadata = paymentSettings?.cod?.enabled;
    const codFromDB = providerMap.get("pp_system_default") === true;
    const codEnabled = codFromMetadata !== undefined ? codFromMetadata === true : codFromDB;

    if (codEnabled) {
      const codConfig = paymentSettings?.cod?.config || {};
      methods.push({
        id: "pp_system_default",
        provider_id: "pp_system_default",
        title: codConfig.title || "پرداخت در محل",
        description:
          codConfig.description || "مبلغ هنگام تحویل دریافت می‌شود",
        enabled: true,
        type: "offline",
      });
    }

    console.log(
      `[Payment Methods] source=store_metadata zarinpal_metadata=${paymentSettings?.zarinpal?.enabled} cod_metadata=${paymentSettings?.cod?.enabled} returned=${methods.length}`
    );

    // No cache — always fresh
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");

    res.status(200).json({ payment_methods: methods });
  } catch (err: any) {
    console.error("[Payment Methods] Error:", err?.message || err);
    res.status(500).json({
      message: "خطا در دریافت روش‌های پرداخت",
      error: err?.message || String(err),
    });
  }
}