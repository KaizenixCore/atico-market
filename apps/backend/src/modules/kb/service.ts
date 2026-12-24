import { MedusaService } from "@medusajs/framework/utils"
import KbDocument from "./models/kb-document"

/**
 * K1 — Knowledge base module service.
 *
 * The service is intentionally thin in K1: it exposes the generated CRUD
 * helpers (listKbDocuments / retrieveKbDocument / createKbDocuments / ...)
 * plus the two lookup helpers the K2 sync and the K3 search need:
 *
 *   - findBySource()  → the existing live document of a source row
 *   - searchByText()  → ILIKE over the normalized `search_text` column
 *
 * The K2 sync (subscriber + job), the K3 API routes and the price/stock
 * enrichment are explicitly OUT of SCOPE of K1.
 */
class KbService extends MedusaService({
  KbDocument,
}) {
  /**
   * Find the live document of a source row (manual document or product).
   * Returns null when the source has not been synced yet.
   */
  async findBySource(source: string, sourceId: string | null) {
    const filters: Record<string, unknown> = { source }

    if (sourceId !== null) {
      filters.source_id = sourceId
    }

    const [document] = await this.listKbDocuments(filters, { take: 1 })

    return document || null
  }

  /**
   * Full-text-ish search over the normalized `search_text` column.
   *
   * Uses ILIKE (case-insensitive) which is the K1 decision: no pg_trgm index
   * is installed, so a trigram index can be added later without changing
   * this method's contract.
   */
  async searchByText(
    query: string,
    options?: { status?: string; limit?: number; offset?: number }
  ) {
    const term = (query ?? "").trim()
    if (!term) {
      return []
    }

    const filters: Record<string, unknown> = {
      search_text: { $ilike: `%${term}%` },
    }

    if (options?.status) {
      filters.status = options.status
    }

    return this.listKbDocuments(filters, {
      take: options?.limit ?? 20,
      skip: options?.offset ?? 0,
    })
  }
}

export default KbService
