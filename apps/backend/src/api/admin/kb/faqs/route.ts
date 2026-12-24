import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { KB_MODULE, normalizeText, toFaqDto, buildFaqFields, validateFaqBody } from "../../../../lib/kb/faq-admin"

export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const kb: any = req.scope.resolve(KB_MODULE)
  const q = typeof req.query.q === "string" ? normalizeText(req.query.q) : ""
  const filters: any = { source: "manual" }
  if (q) filters.search_text = { $ilike: `%${q}%` }
  const [docs, count] = await kb.listAndCountKbDocuments(filters, { take: 500 })
  const faqs = docs.map(toFaqDto).sort((a: any, b: any) =>
    a.sort_order - b.sort_order || String(a.created_at).localeCompare(String(b.created_at)))
  res.json({ faqs, count })
}

export const POST = async (req: MedusaRequest, res: MedusaResponse) => {
  const b: any = req.body ?? {}
  const err = validateFaqBody(b, false)
  if (err) return res.status(400).json({ message: err })
  const kb: any = req.scope.resolve(KB_MODULE)
  const created = await kb.createKbDocuments({
    source: "manual",
    source_id: null,
    ...buildFaqFields(b.question, b.answer, b.active ?? false, b.sort_order ?? 0, { category: b.category ?? "general" }),
  })
  res.status(201).json({ faq: toFaqDto(created) })
}