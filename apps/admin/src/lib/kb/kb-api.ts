import { adminApiFetch } from "../medusa-client"

export type KbFaq = {
  id: string; question: string; answer: string
  active: boolean; sort_order: number; category?: string; updated_at?: string
}
export type FaqInput = Partial<Omit<KbFaq, "id" | "updated_at">>

export async function listFaqs(q = ""): Promise<KbFaq[]> {
  const r: any = await adminApiFetch(`/admin/kb/faqs${q ? `?q=${encodeURIComponent(q)}` : ""}`)
  return r.faqs ?? []
}
export async function createFaq(data: FaqInput): Promise<KbFaq> {
  const r: any = await adminApiFetch(`/admin/kb/faqs`, { method: "POST", body: JSON.stringify(data) })
  return r.faq
}
export async function updateFaq(id: string, data: FaqInput): Promise<KbFaq> {
  const r: any = await adminApiFetch(`/admin/kb/faqs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
  return r.faq
}

export async function deleteFaq(id: string): Promise<void> {
  await adminApiFetch(`/admin/kb/faqs/${id}`, { method: "DELETE" })
}

export type BulkAction = "delete" | "activate" | "deactivate"

export async function bulkAction(
  action: BulkAction,
  ids: string[]
): Promise<{ affected: number; skipped: string[] }> {
  return adminApiFetch<{ affected: number; skipped: string[] }>(
    "/admin/kb/faqs/bulk",
    { method: "POST", body: JSON.stringify({ action, ids }) }
  )
}