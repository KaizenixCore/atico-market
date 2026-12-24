import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * GET  /admin/telegram/credentials — وضعیت امن اعتبارنامه‌ها (بدون مقدار خام)
 * PUT  /admin/telegram/credentials — ذخیره/به‌روزرسانی (رمزنگاری‌شده؛ undefined=بدون تغییر)
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  res.json(await service.getCredentialSettings(false));
}

export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const body = (req.body || {}) as {
    botToken?: string;
    relaySecret?: string;
    apiBase?: string;
    channelId?: string;
  };

  // اعتبارسنجی
  if (body.botToken !== undefined && body.botToken !== "") {
    if (!/^\d+:[A-Za-z0-9_-]{30,}$/.test(body.botToken)) {
      return res.status(400).json({ message: "فرمت توکن ربات نامعتبر است" });
    }
  }
  if (body.relaySecret !== undefined && body.relaySecret !== "") {
    if (String(body.relaySecret).length < 32) {
      return res.status(400).json({ message: "RELAY_SECRET باید حداقل ۳۲ کاراکتر باشد" });
    }
  }
  if (body.apiBase !== undefined && body.apiBase !== "") {
    if (!/^https:\/\//.test(body.apiBase)) {
      return res.status(400).json({ message: "آدرس رله باید https باشد" });
    }
  }
  if (body.channelId !== undefined && body.channelId !== "") {
    if (!/^-?\d+$|^@\w+$/.test(body.channelId)) {
      return res.status(400).json({ message: "شناسه کانال نامعتبر است" });
    }
  }

  try {
    const result = await service.saveTelegramCredentials({
      botToken: body.botToken || undefined,
      relaySecret: body.relaySecret || undefined,
      apiBase: body.apiBase || undefined,
      channelId: body.channelId || undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در ذخیره اعتبارنامه") });
  }
}