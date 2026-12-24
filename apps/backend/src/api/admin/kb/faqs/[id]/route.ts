import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  KB_MODULE,
  toFaqDto,
  buildFaqFields,
  validateFaqBody,
  bulkDelete,
} from "../../../../../lib/kb/faq-admin"

async function findDoc(req: MedusaRequest) {
  const kb: any = req.scope.resolve(KB_MODULE)
  const [doc] = await kb.listKbDocuments({ id: req.params.id }, { take: 1 })
  return { kb, doc }
}

function ensureManual(doc: any, res: MedusaResponse): boolean {
  if (!doc) return false
  if (doc.source !== "manual") {
    res.status(403).json({ message: "این مورد برای مدیر قابل تغییر نیست" })
    return false
  }
  return true
}

export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const { doc } = await findDoc(req)
  if (!doc) return res.status(404).json({ message: "FAQ یافت نشد" })
  res.json({ faq: toFaqDto(doc) })
}

export const POST = async (req: MedusaRequest, res: MedusaResponse) => {
  const b: any = req.body ?? {}
  const err = validateFaqBody(b, true)
  if (err) return res.status(400).json({ message: err })
  const { kb, doc } = await findDoc(req)
  if (!doc) return res.status(404).json({ message: "FAQ یافت نشد" })
  if (!ensureManual(doc, res)) return
  const cur = toFaqDto(doc)
  const updated = await kb.updateKbDocuments({
    id: doc.id,
    ...buildFaqFields(
      b.question ?? cur.question, b.answer ?? cur.answer,
      b.active ?? cur.active, b.sort_order ?? cur.sort_order, { ...(doc.metadata ?? {}), category: b.category ?? cur.category }),
  })
  res.json({ faq: toFaqDto(Array.isArray(updated) ? updated[0] : updated) })
}

/**
 * PATCH /admin/kb/faqs/:id — ویرایش یا-toggle فعال/غیرفعال یک FAQ دستی.
 * source=product با 403 پاسخ داده می‌شود.
 */
export const PATCH = async (req: MedusaRequest, res: MedusaResponse) => {
  const b: any = req.body ?? {}
  const err = validateFaqBody(b, true)
  if (err) return res.status(400).json({ message: err })
  const { kb, doc } = await findDoc(req)
  if (!doc) return res.status(404).json({ message: "FAQ یافت نشد" })
  if (!ensureManual(doc, res)) return

  const cur = toFaqDto(doc)
  const updated = await kb.updateKbDocuments({
    id: doc.id,
    ...buildFaqFields(
      b.question ?? cur.question,
      b.answer ?? cur.answer,
      b.active ?? cur.active,
      b.sort_order ?? cur.sort_order,
      { ...(doc.metadata ?? {}), category: b.category ?? cur.category }
    ),
  })
  res.json({ faq: toFaqDto(Array.isArray(updated) ? updated[0] : updated) })
}

/**
 * DELETE /admin/kb/faqs/:id — حذف تکی یک FAQ دستی (soft-delete).
 * source=product با 403 پاسخ داده می‌شود.
 */
export const DELETE = async (req: MedusaRequest, res: MedusaResponse) => {
  const { kb, doc } = await findDoc(req)
  if (!doc) return res.status(404).json({ message: "FAQ یافت نشد" })
  if (!ensureManual(doc, res)) return
  await bulkDelete([doc.id])
  res.status(204).send()
}