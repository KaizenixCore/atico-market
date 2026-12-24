import {
  ArchiveBodySchema,
  SupplierCreateSchema,
  SupplierUpdateSchema,
  buildSupplierView,
  computePurchaseTotals,
  evaluateHardDelete,
  evaluateSupplierSelection,
  normalizeSupplierName,
  parseListParams,
  parsePageParams,
  serializeSupplier,
  type SupplierRow,
} from "../../../api/admin/suppliers/helpers"

/**
 * G60-A — unit tests for the PURE supplier helpers (no DB, no HTTP).
 * Mirrors the style of modules/product-cost/__tests__/sale-window.unit.spec.ts.
 */

const row = (over: Partial<SupplierRow>): SupplierRow => ({
  id: "sup_1",
  name: "مهدی",
  phone: null,
  address: null,
  notes: null,
  is_active: true,
  deleted_at: null,
  ...over,
})

describe("normalizeSupplierName", () => {
  it("collapses whitespace + trims", () => {
    expect(normalizeSupplierName("  مهدی   آرایشگر ")).toBe("مهدی آرایشگر")
  })
  it("maps Arabic yeh/kaf to Persian and ZWNJ to a space", () => {
    expect(normalizeSupplierName("\u0643\u064A")).toBe("\u06A9\u06CC")
    expect(normalizeSupplierName("مهدی\u200cآرایشگر")).toBe("مهدی آرایشگر")
  })
  it("is safe for null/undefined", () => {
    expect(normalizeSupplierName(null)).toBe("")
    expect(normalizeSupplierName(undefined)).toBe("")
  })
})

describe("supplier input schemas", () => {
  it("create accepts a minimal valid body and rejects an empty name", () => {
    expect(SupplierCreateSchema.safeParse({ name: "علی" }).success).toBe(true)
    expect(SupplierCreateSchema.safeParse({ name: "   " }).success).toBe(false)
    expect(SupplierCreateSchema.safeParse({ name: "" }).success).toBe(false)
    expect(SupplierCreateSchema.safeParse({}).success).toBe(false)
    expect(SupplierCreateSchema.safeParse({ name: "a".repeat(201) }).success).toBe(false)
  })
  it("update is partial (empty body allowed, bad type rejected)", () => {
    expect(SupplierUpdateSchema.safeParse({}).success).toBe(true)
    expect(SupplierUpdateSchema.safeParse({ name: "ب" }).success).toBe(true)
    expect(SupplierUpdateSchema.safeParse({ is_active: "yes" }).success).toBe(false)
  })
  it("archive body requires a boolean", () => {
    expect(ArchiveBodySchema.safeParse({ archived: true }).success).toBe(true)
    expect(ArchiveBodySchema.safeParse({ archived: false }).success).toBe(true)
    expect(ArchiveBodySchema.safeParse({ archived: "true" }).success).toBe(false)
    expect(ArchiveBodySchema.safeParse({}).success).toBe(false)
  })
})

describe("parseListParams (list filters + pagination)", () => {
  it("defaults to active / page 1 / pageSize 50", () => {
    expect(parseListParams({})).toEqual({
      q: "",
      status: "active",
      page: 1,
      pageSize: 50,
      skip: 0,
    })
  })
  it("clamps pageSize to 50 and computes skip", () => {
    const p = parseListParams({ status: "archived", page: "3", pageSize: "200" })
    expect(p.status).toBe("archived")
    expect(p.page).toBe(3)
    expect(p.pageSize).toBe(50)
    expect(p.skip).toBe(100)
  })
  it("falls back to active for an unknown status and trims q", () => {
    expect(parseListParams({ status: "bogus" }).status).toBe("active")
    expect(parseListParams({ status: "all" }).status).toBe("all")
    expect(parseListParams({ q: " علی " }).q).toBe("علی")
  })
})

describe("parsePageParams", () => {
  it("defaults and clamps", () => {
    expect(parsePageParams({})).toEqual({ page: 1, pageSize: 50, skip: 0 })
    expect(parsePageParams({ page: "2", pageSize: "10" })).toEqual({
      page: 2,
      pageSize: 10,
      skip: 10,
    })
    expect(parsePageParams({ pageSize: "999" }).pageSize).toBe(50)
  })
})

describe("evaluateHardDelete (409 while referenced)", () => {
  it("blocks on product refs", () => {
    const v = evaluateHardDelete({ productRefs: 2, purchaseRefs: 0 })
    expect(v).toEqual({ allowed: false, status: 409, reason: "product_refs", count: 2 })
  })
  it("blocks on purchase refs", () => {
    const v = evaluateHardDelete({ productRefs: 0, purchaseRefs: 3 })
    expect(v).toEqual({ allowed: false, status: 409, reason: "purchase_refs", count: 3 })
  })
  it("product refs win when both are present", () => {
    const v = evaluateHardDelete({ productRefs: 1, purchaseRefs: 5 })
    expect(v.allowed).toBe(false)
    if (!v.allowed) expect(v.reason).toBe("product_refs")
  })
  it("allows delete with no refs", () => {
    expect(evaluateHardDelete({ productRefs: 0, purchaseRefs: 0 })).toEqual({
      allowed: true,
      status: 200,
      reason: null,
      count: 0,
    })
  })
})

describe("evaluateSupplierSelection (pricing write guard)", () => {
  it("null/undefined supplier is always fine (legacy fallback)", () => {
    expect(evaluateSupplierSelection({ supplierId: null }).ok).toBe(true)
    expect(evaluateSupplierSelection({ supplierId: undefined }).ok).toBe(true)
  })
  it("missing supplier -> 400 supplier_not_found", () => {
    const v = evaluateSupplierSelection({ supplierId: "sup_x", supplier: null })
    expect(v).toEqual({ ok: false, status: 400, message: "supplier_not_found" })
  })
  it("archived (deleted_at set) -> 400 supplier_archived", () => {
    const v = evaluateSupplierSelection({
      supplierId: "sup_1",
      supplier: { deleted_at: "2026-10-01T00:00:00.000Z", is_active: true },
    })
    expect(v).toEqual({ ok: false, status: 400, message: "supplier_archived" })
  })
  it("inactive supplier -> 400 supplier_inactive", () => {
    const v = evaluateSupplierSelection({
      supplierId: "sup_1",
      supplier: { deleted_at: null, is_active: false },
    })
    expect(v).toEqual({ ok: false, status: 400, message: "supplier_inactive" })
  })
  it("live + active supplier -> ok", () => {
    expect(
      evaluateSupplierSelection({
        supplierId: "sup_1",
        supplier: { deleted_at: null, is_active: true },
      }).ok
    ).toBe(true)
  })
})

describe("buildSupplierView (join + legacy fallback)", () => {
  const lookup = new Map<string, SupplierRow>([["sup_1", row({ id: "sup_1", name: "مهدی" })]])

  it("uses the joined name and IGNORES a client legacy name when supplier_id is set", () => {
    expect(buildSupplierView({ supplier_id: "sup_1", supplier_name: "OLD" }, lookup)).toEqual({
      id: "sup_1",
      name: "مهدی",
      is_active: true,
      legacy: false,
    })
  })
  it("legacy product (supplier_id null + supplier_name set) still reads correctly", () => {
    expect(
      buildSupplierView({ supplier_id: null, supplier_name: "مهدی آرایشگر" }, lookup)
    ).toEqual({
      id: null,
      name: "مهدی آرایشگر",
      is_active: null,
      legacy: true,
    })
  })
  it("returns null when there is neither reference", () => {
    expect(buildSupplierView({ supplier_id: null, supplier_name: null }, lookup)).toBeNull()
    expect(buildSupplierView(null, lookup)).toBeNull()
  })
  it("keeps the id when the row is missing from the lookup", () => {
    expect(buildSupplierView({ supplier_id: "gone" }, lookup)).toEqual({
      id: "gone",
      name: null,
      is_active: null,
      legacy: false,
    })
  })
})

describe("computePurchaseTotals", () => {
  it("sums quantity/amount and reports the latest purchase", () => {
    const t = computePurchaseTotals([
      { quantity: 2, unit_cost_toman: 1000, purchased_at: "2026-01-01T00:00:00.000Z" },
      { quantity: 1, unit_cost_toman: 500, purchased_at: "2026-02-01T00:00:00.000Z" },
    ])
    expect(t).toEqual({
      purchase_count: 2,
      total_quantity: 3,
      total_amount_toman: 2500,
      last_purchased_at: "2026-02-01T00:00:00.000Z",
      last_unit_cost_toman: 500,
    })
  })
  it("handles bigNumber objects and the empty case", () => {
    const t = computePurchaseTotals([
      {
        quantity: 3,
        unit_cost_toman: { numeric: "1000" },
        purchased_at: "2026-03-01T00:00:00.000Z",
      },
    ])
    expect(t.total_amount_toman).toBe(3000)
    expect(computePurchaseTotals([])).toEqual({
      purchase_count: 0,
      total_quantity: 0,
      total_amount_toman: 0,
      last_purchased_at: null,
      last_unit_cost_toman: null,
    })
  })
})

describe("serializeSupplier", () => {
  it("exposes only the public fields and defaults is_active=true", () => {
    expect(
      serializeSupplier({ id: "sup_1", name: "x", is_active: false, deleted_at: null })
    ).toEqual({
      id: "sup_1",
      name: "x",
      phone: null,
      address: null,
      notes: null,
      is_active: false,
      deleted_at: null,
    })
    expect(serializeSupplier({ id: "sup_2", name: "y" }).is_active).toBe(true)
  })
})

