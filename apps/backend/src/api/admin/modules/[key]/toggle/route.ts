import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MODULES_MODULE } from "../../../../../modules/modules"

/**
 * POST /api/admin/modules/:key/toggle
 * تغییر وضعیت فعال/غیرفعال یک ماژول بر اساس key (مثل "telegram_bot").
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE)
  const { key } = req.params as { key: string }

  if (!key) {
    return res.status(400).json({ message: "key الزامی است" })
  }

  try {
    const updated = await service.toggleModule(key)
    res.json({ module: updated })
  } catch (err: any) {
    const message = String(err?.message || "")
    if (message.includes("not found")) {
      return res.status(404).json({ message: `ماژولی با کلید «${key}» یافت نشد` })
    }
    res.status(500).json({ message: message || "خطای داخلی سرور" })
  }
}