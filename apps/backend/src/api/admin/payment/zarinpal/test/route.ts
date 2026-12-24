import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { getBackendUrl } from "../../../../../lib/public-urls";

/**
 * Load Zarinpal config from store metadata (no HTTP to /admin/store)
 */
async function getZarinpalConfigFromStore(req: MedusaRequest) {
  const query = req.scope.resolve("query");
  const { data } = await query.graph({
    entity: "store",
    fields: ["id", "metadata"],
  });

  const store = data?.[0];
  if (!(store?.metadata as any)?.payment_settings?.zarinpal?.config) {
    return null;
  }

  return (store.metadata as any).payment_settings.zarinpal.config;
}

/**
 * POST /admin/payment/zarinpal/test
 *
 * تست اتصال به زرین‌پال از سمت سرور
 * ⚠️ مرورگر هیچوقت مستقیم به zarinpal.com درخواست نمی‌زند
 *
 * Body (اختیاری):
 * { merchant_id?, sandbox?, currency? }
 * اگر body خالی باشد، از تنظیمات ذخیره‌شده در فروشگاه می‌خواند
 */
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = (req.body || {}) as {
      merchant_id?: string;
      sandbox?: boolean;
      currency?: string;
    };

    let merchant_id = body.merchant_id;
    let sandbox = body.sandbox;
    let currency = body.currency;

    // If no merchant_id in body, try to read from saved settings
    if (!merchant_id) {
      const savedConfig = await getZarinpalConfigFromStore(req);
      if (savedConfig) {
        merchant_id = savedConfig.merchant_id;
        sandbox = savedConfig.sandbox;
        currency = savedConfig.currency;
      }
    }

    if (!merchant_id) {
      res.status(400).json({
        success: false,
        code: "-10",
        message: "Merchant ID الزامی است",
      });
      return;
    }

    const baseUrl = sandbox
      ? "https://sandbox.zarinpal.com"
      : "https://payment.zarinpal.com";

    const zarinpalBody = {
      merchant_id,
      amount: 1000, // حداقل مبلغ به ریال
      currency: currency || "IRT",
      callback_url: `${getBackendUrl()}/payment/zarinpal/verify`,
      description: "تست اتصال زرین‌پال - آتیکو مارکت",
      metadata: {
        mobile: "09120000000",
        auto_verify: false,
      },
    };

    const zarinpalRes = await fetch(
      `${baseUrl}/pg/v4/payment/request.json`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(zarinpalBody),
      }
    );

    if (!zarinpalRes.ok) {
      const errorText = await zarinpalRes.text();
      console.error("[Zarinpal Test] HTTP error:", errorText);
      res.status(502).json({
        success: false,
        code: "-99",
        message: "خطا در ارتباط با سرور زرین‌پال",
      });
      return;
    }

    const data = await zarinpalRes.json();
    const code = data.data?.code;
    const authority = data.data?.authority || "";

    const codeMessages: Record<string, string> = {
      "100": "اتصال به زرین‌پال با موفقیت برقرار شد.",
      "-9": "خطای اعتبارسنجی - اطلاعات ناقص",
      "-10": "IP یا Merchant ID اشتباه است",
      "-11": "Merchant ID فعال نیست",
      "-14": "Callback URL با دامنه درگاه مغایرت دارد",
      "-15": "درگاه تعلیق شده است",
    };

    if (code === 100) {
      res.json({
        success: true,
        code: 100,
        authority,
        message: codeMessages["100"],
      });
    } else {
      res.json({
        success: false,
        code: code ?? "-99",
        message: codeMessages[String(code)] || `خطای ناشناخته (کد: ${code})`,
      });
    }
  } catch (error) {
    console.error("[Zarinpal Test] Error:", error);
    res.status(500).json({
      success: false,
      code: "-99",
      message: "خطای داخلی سرور",
    });
  }
}