import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

export const KB_MODULE = "kb"

const MIN_Q_LEN = 2
const MAX_LIMIT = 10
const BODY_MAX = 500

export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : ""
  if (q.length < MIN_Q_LEN) {
    res.status(400).json({
      message: `کلمات جست‌وجو حداقل ${MIN_Q_LEN} کاراکتر باشد.`,
    })
    return
  }

  let limit = MAX_LIMIT
  if (req.query.limit !== undefined) {
    const parsed = Number(req.query.limit)
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > MAX_LIMIT) {
      res.status(400).json({ message: `حداکثر limit ${MAX_LIMIT} است.` })
      return
    }
    limit = parsed
  }

  try {
    const kb: any = req.scope.resolve(KB_MODULE)
    const docs = await kb.searchByText(q, {
      status: "published",
      limit,
      offset: 0,
    })

    const results = (docs ?? []).map((doc: any) => ({
      id: doc.id,
      source: doc.source,
      title: doc.title,
      body: String(doc.body ?? "").slice(0, BODY_MAX),
      price_amount: doc.price_amount,
      currency_code: doc.currency_code,
      stock_quantity: doc.stock_quantity,
    }))

    res.status(200).json({ results, count: results.length, q })
  } catch (error) {
    console.error("[chat/kb/search] خطا:", error)
    res.status(500).json({ message: "جست‌وجو در پایگاه دانش ناموفق بود." })
  }
}
