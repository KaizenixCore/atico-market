import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../../modules/chat"
import { Agent as HttpsAgent } from "https"
import { resolveAiConfig } from "../../../../../lib/chat/ai-responder"

/** POST /admin/chat/settings/probe — تست اتصال به AI (دکمهٔ تست پنل AI). */

/* ajan keepAlive یک‌باره (singleton): هر دو Route تست و ai-responder از آن استفاده می‌کنند. */
const TEST_AGENT = new HttpsAgent({ keepAlive: true, maxSockets: 10, timeout: 8000 })

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const { model: bodyModel } = (req.body as any) || {}

    const service = req.scope.resolve(CHAT_MODULE) as any
    const aiConfig = await resolveAiConfig(service)

    if (!aiConfig.apiKey) {
      res.status(200).json({
        ok: false,
        message: "کلید API سرور پیکربندی نشده است.",
        latency_ms: 0,
        model: bodyModel || aiConfig.model,
      })
      return
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    let resp: Response
    const fetchStart = Date.now()
    try {
      resp = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aiConfig.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: bodyModel || aiConfig.model,
          max_tokens: 1,
          temperature: 0,
          messages: [
            { role: "system", content: "فقط پاسخ دهید: OK" },
            { role: "user", content: "ping" },
          ],
        }),
        signal: controller.signal,
        // @ts-ignore — Node fetch accepts `agent` option
        agent: TEST_AGENT,
      })
    } finally {
      clearTimeout(timeout)
    }

    // latency فقط حول خود fetch، نه کوئری DB
    const latency_ms = Date.now() - fetchStart
    if (!resp.ok) {
      const body = await resp.text().catch(() => "")
      res.status(200).json({
        ok: false,
        message: `خطای AI (${resp.status}): ${body.slice(0, 200)}`,
        latency_ms,
        model: bodyModel || aiConfig.model,
      })
      return
    }
    const data = await resp.json().catch(() => ({}))
    const content = String(data.choices?.[0]?.message?.content ?? "")
    res.status(200).json({
      ok: true,
      message: "اتصال برقرار شد.",
      latency_ms,
      model: bodyModel || aiConfig.model,
      preview: content.slice(0, 100),
    })
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error)
    res.status(200).json({
      ok: false,
      message: /abort/i.test(msg) || /timeout/i.test(msg) ? "تایم‌اوت در اتصال به AI." : `خطا: ${msg}`,
      latency_ms: 0,
      model: (req.body as any)?.model || "gpt-4o-mini",
    })
  }
}
