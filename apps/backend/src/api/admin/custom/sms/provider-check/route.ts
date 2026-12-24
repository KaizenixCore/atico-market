import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { getProvider } from "../../../../../lib/sms/registry";
import { loadSmsSettings } from "../../../../../lib/sms/settings";

/**
 * G50 — POST /admin/custom/sms/provider-check  { provider: 'ippanel' | 'melipayamak' }
 * تست اتصال/اعتبار هر provider. همیشه 200 برمی‌گرداند.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const body = (req.body || {}) as Record<string, any>;
    const name = body.provider === "melipayamak" ? "melipayamak" : "ippanel";
    const settings = loadSmsSettings();
    const provider = getProvider(name, settings);

    if (!provider.isConfigured()) {
      res.json({
        success: false,
        configured: false,
        message: name === "melipayamak"
          ? "اعتبارنامهٔ ملی‌پیامک در env سرور تنظیم نشده است (MELIPAYAMAK_USERNAME/PASSWORD/FROM)."
          : "کلید API یا شمارهٔ فرستندهٔ IPPanel تنظیم نشده است.",
      });
      return;
    }

    const health = await provider.checkHealth();
    let message: string;
    if (health.ok) {
      message = health.credit !== undefined
        ? `اتصال برقرار است. اعتبار: ${Number(health.credit).toLocaleString("en-US")}`
        : "اتصال برقرار است.";
    } else {
      message = health.message || "اتصال برقرار نشد.";
    }

    res.json({ success: health.ok, configured: true, credit: health.credit, message });
  } catch {
    res.json({ success: false, message: "خطا در بررسی اتصال سرویس پیامک." });
  }
}
