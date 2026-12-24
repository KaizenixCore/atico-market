import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { Modules } from "@medusajs/framework/utils";

const DEFAULT_PAYMENT_SETTINGS = {
  zarinpal: {
    enabled: false,
    config: {
      merchant_id: "",
      sandbox: true,
      currency: "IRT",
      auto_verify: true,
      description_template: "پرداخت سفارش #{order_id} در آتیکو مارکت",
    },
  },
  cod: {
    enabled: true,
    config: {
      title: "پرداخت در محل",
      description: "مبلغ هنگام تحویل دریافت می‌شود",
    },
  },
  bank_mellat: {
    enabled: false,
    config: {
      title: "درگاه ملت",
      description: "پرداخت با درگاه بانک ملت",
    },
  },
};

async function getStore(req: MedusaRequest) {
  const query = req.scope.resolve("query");

  const { data } = await query.graph({
    entity: "store",
    fields: ["id", "metadata"],
  });

  const store = data?.[0];
  if (!store?.id) {
    throw new Error("Store not found. Cannot load payment settings.");
  }

  return store;
}

/**
 * GET /admin/payment/settings
 *
 * خواندن تنظیمات پرداخت از Store Metadata
 * ⚠️ بدون وابستگی به /admin/store HTTP
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const store = await getStore(req);

    const metadata =
      store.metadata && typeof store.metadata === "object"
        ? store.metadata
        : {};

    const paymentSettings = metadata.payment_settings || DEFAULT_PAYMENT_SETTINGS;

    res.status(200).json({
      payment_settings: paymentSettings,
    });
  } catch (err: any) {
    console.error("[Payment Settings GET] Error:", err?.message || err);
    res.status(500).json({
      message: "خطا در دریافت تنظیمات پرداخت",
      error: err?.message || String(err),
    });
  }
}

/**
 * POST /admin/payment/settings
 *
 * ذخیره تنظیمات پرداخت در Store Metadata
 * ⚠️ بدون وابستگی به /admin/store HTTP
 *
 * Body: { payment_settings: { ... } }
 */
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = req.body as Record<string, unknown> | undefined;

    if (!body?.payment_settings) {
      res.status(400).json({
        message: "payment_settings در بدنه درخواست الزامی است",
      });
      return;
    }

    const store = await getStore(req);

    const currentMetadata =
      store.metadata && typeof store.metadata === "object"
        ? store.metadata
        : {};

    const nextMetadata = {
      ...currentMetadata,
      payment_settings: body.payment_settings,
    };

    // Use Medusa v2 Store Module Service directly (no HTTP to /admin/store)
    const storeModuleService = req.scope.resolve(Modules.STORE);
    await storeModuleService.updateStores(store.id, {
      metadata: nextMetadata,
    });

    // The /store/payment/methods route now reads enabled from store.metadata.payment_settings
    // as its PRIMARY source of truth (with payment_provider table as fallback).
    // So only updating store metadata above is sufficient for Bug #4 fix.

    res.status(200).json({
      success: true,
      message: "تنظیمات پرداخت با موفقیت ذخیره شد.",
      payment_settings: body.payment_settings,
    });
  } catch (err: any) {
    console.error("[Payment Settings POST] Error:", err?.message || err);
    res.status(500).json({
      message: "خطا در ذخیره تنظیمات پرداخت",
      error: err?.message || String(err),
    });
  }
}