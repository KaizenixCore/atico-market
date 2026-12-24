import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { CHAT_MODULE } from "../../../../modules/chat"

/**
 * GET /admin/chat/usage
 * آمار استفاده از AI: روزانه/ماهانه، سقف و هزینه تخمینی تومان.
 * (In-Memory Dev-Speicher، بدون Migration.)
 */
interface ChatSettingsServiceLike {
  getAiUsage(): Promise<{
    requests_today: number
    tokens_today: { prompt: number; completion: number; total: number }
    requests_this_month: number
    tokens_this_month: { prompt: number; completion: number; total: number }
  }>
  getChatSettings?(): Promise<Record<string, any> | null>
}

export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const service = req.scope.resolve(CHAT_MODULE) as ChatSettingsServiceLike
    const usage = await service.getAiUsage?.() ?? {
      requests_today: 0,
      tokens_today: { prompt: 0, completion: 0, total: 0 },
      requests_this_month: 0,
      tokens_this_month: { prompt: 0, completion: 0, total: 0 },
    }

    // سقف‌ها از تنظیمات چت (انجام 없이landır)
    const row = await service.getChatSettings?.() ?? null
    const capType = row?.ai_cap_type ?? "toman"
    const dailyCap = Number(row?.ai_cap_daily ?? 0)
    const monthlyCap = Number(row?.ai_cap_monthly ?? 0)

    // تخمینی هزینه: ۱۰۰۰ توکن ≈ ۱۰۰ تومان (فقط برای نمایش در پنل dev)
    const TOKEN_PER_TOMAN = 1000
    const costTodayToman = Math.round((usage.tokens_today.total / TOKEN_PER_TOMAN))
    const costMonthToman = Math.round((usage.tokens_this_month.total / TOKEN_PER_TOMAN))

    res.status(200).json({
      today: {
        requests: usage.requests_today,
        tokens: usage.tokens_today.total,
        cost_toman: costTodayToman,
      },
      month: {
        requests: usage.requests_this_month,
        tokens: usage.tokens_this_month.total,
        cost_toman: costMonthToman,
      },
      limit_type: capType,
      daily_cap: dailyCap,
      monthly_cap: monthlyCap,
    })
  } catch (error) {
    console.error(
      "[admin/chat/usage GET] Fehler:",
      error instanceof Error ? error.message : String(error)
    )
    res.status(200).json({
      today: { requests: 0, tokens: 0, cost_toman: 0 },
      month: { requests: 0, tokens: 0, cost_toman: 0 },
      limit_type: "toman",
      daily_cap: 0,
      monthly_cap: 0,
    })
  }
}