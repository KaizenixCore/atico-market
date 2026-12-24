/**
 * G61-S2 — unit spec for the bulk product CREATE + UPDATE helpers (no DB).
 *
 * Every function under test is either PURE (handle generation, metadata key
 * mapping, sparse update building, completeness) or a thin IO wrapper driven
 * with fake scopes + mocked core-flow workflows — so the dry-run/zero-write,
 * idempotency, dedupe, STALE_ROW and per-product atomicity guarantees are
 * verified without touching the database.
 */
import { Modules } from "@medusajs/framework/utils"

const mockRun = jest.fn()

jest.mock("@medusajs/medusa/core-flows", () => {
  const flow = () => ({ run: mockRun })
  return {
    createProductsWorkflow: jest.fn(flow),
    updateProductsWorkflow: jest.fn(flow),
    batchProductVariantsWorkflow: jest.fn(flow),
    createInventoryLevelsWorkflow: jest.fn(flow),
    batchInventoryItemLevelsWorkflow: jest.fn(flow),
  }
})

import {
  BulkProductBodySchema,
  MAX_PRODUCT_ROWS,
  PRODUCT_ERRORS,
  applyBulkProductRows,
  buildCreateProductInput,
  buildProductMetadata,
  buildUpdateInput,
  buildVariantUpdate,
  generateHandle,
  hasVariantEdits,
  resolveBulkProductDefaults,
  validateBulkProductRows,
  type BulkProductDefaults,
  type BulkProductRowInput,
} from "../product-helpers"
import { computeCompleteness } from "../helpers"

const DEFAULTS: BulkProductDefaults = {
  sales_channel_id: "sc_1",
  shipping_profile_id: "sp_1",
  stock_location_id: "sloc_1",
}

const row = (over: Partial<BulkProductRowInput> = {}): BulkProductRowInput => ({
  client_key: "ck_1",
  title: "ماشین لباسشویی بوش سری ۶",
  ...over,
})

interface FakeData {
  products?: any[]
  variants?: any[]
  categories?: any[]
}

function filterById(list: any[], ids: unknown): any[] {
  const set = Array.isArray(ids) ? ids : [ids]
  return list.filter((x) => set.includes(x.id))
}
function filterByHandle(list: any[], handles: unknown): any[] {
  const set = Array.isArray(handles) ? handles : [handles]
  return list.filter((x) => set.includes(x.handle))
}
function filterBySku(list: any[], skus: unknown): any[] {
  const set = Array.isArray(skus) ? skus : [skus]
  return list.filter((x) => set.includes(x.sku))
}

function makeScope(data: FakeData) {
  const productSvc = {
    listProducts: async (filters: any) => {
      let out = data.products ?? []
      if (filters.id) out = filterById(out, filters.id)
      if (filters.handle) out = filterByHandle(out, filters.handle)
      return out
    },
    listProductVariants: async (filters: any) => {
      let out = data.variants ?? []
      if (filters.sku) out = filterBySku(out, filters.sku)
      if (filters.product_id) out = out.filter((v) => (filters.product_id as string[]).includes(v.product_id))
      return out
    },
    listProductCategories: async (filters: any) => filterById(data.categories ?? [], filters.id),
  }
  const storeSvc = { listStores: async () => [{ default_sales_channel_id: "sc_1" }] }
  const salesSvc = { listSalesChannels: async () => [{ id: "sc_1" }] }
  const fulfillSvc = { listShippingProfiles: async () => [{ id: "sp_1" }] }
  const stockSvc = { listStockLocations: async () => [{ id: "sloc_1" }] }
  const inventorySvc = { listInventoryLevels: async () => [] }

  return {
    resolve: (key: string) => {
      switch (key) {
        case Modules.PRODUCT:
          return productSvc
        case Modules.STORE:
          return storeSvc
        case Modules.SALES_CHANNEL:
          return salesSvc
        case Modules.FULFILLMENT:
          return fulfillSvc
        case Modules.STOCK_LOCATION:
          return stockSvc
        case Modules.INVENTORY:
          return inventorySvc
        default:
          return null
      }
    },
  }
}

beforeEach(() => {
  mockRun.mockReset()
})

describe("MAX_ROWS cap = 50 (zod-refined)", () => {
  it("accepts exactly MAX_PRODUCT_ROWS rows", () => {
    const rows = Array.from({ length: MAX_PRODUCT_ROWS }, (_, i) => ({
      client_key: `ck_${i}`,
      title: `محصول ${i}`,
    }))
    expect(BulkProductBodySchema.safeParse({ rows }).success).toBe(true)
  })

  it("rejects MAX_PRODUCT_ROWS + 1 rows with the max_rows machine code", () => {
    const rows = Array.from({ length: MAX_PRODUCT_ROWS + 1 }, (_, i) => ({
      client_key: `ck_${i}`,
      title: `محصول ${i}`,
    }))
    const r = BulkProductBodySchema.safeParse({ rows })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error!.issues)).toContain(PRODUCT_ERRORS.maxRows)
  })
})

describe("handle generation from a Persian title (G61-S3 carry-over)", () => {
  it("keeps Persian letters in a non-empty handle — «کرم مو ۱۰ در ۱ گارنیر ۴۰۰ میل»", () => {
    const handle = generateHandle("کرم مو ۱۰ در ۱ گارنیر ۴۰۰ میل")
    expect(handle.length).toBeGreaterThan(0)
    // Persian letters survive the slug; Persian digits normalise to latin.
    expect(handle).toMatch(/[\u0600-\u06FF]/)
    expect(handle).toMatch(/^[\u0600-\u06FFa-z0-9-]+$/)
    expect(handle).toContain("کرم")
  })

  it("is deterministic (stable dedupe key across retries)", () => {
    const title = "کرم مو ۱۰ در ۱ گارنیر ۴۰۰ میل"
    expect(generateHandle(title)).toBe(generateHandle(title))
  })

  it("produces a readable handle for a typical product title, stable across retries", () => {
    const handle = generateHandle("ماشین لباسشویی بوش سری ۶")
    expect(handle.length).toBeGreaterThan(0)
    expect(generateHandle("ماشین لباسشویی بوش سری ۶")).toBe(handle)
    expect(handle).toMatch(/^[\u0600-\u06FFa-z0-9-]+$/)
  })

  it("falls back to a deterministic p- hash when the title has no letters", () => {
    const handle = generateHandle("!!!")
    expect(handle).toMatch(/^p-[a-z0-9]+$/)
    expect(generateHandle("!!!")).toBe(handle)
  })
})

describe("create payload shape (STEP 0 single-variant + metadata keys)", () => {
  it("defaults status to draft and assigns sales channel + shipping profile", () => {
    const product = buildCreateProductInput(row(), DEFAULTS) as any
    expect(product.status).toBe("draft")
    expect(product.shipping_profile_id).toBe("sp_1")
    expect(product.sales_channels).toEqual([{ id: "sc_1" }])
    expect(product.options).toEqual([{ title: "نوع", values: ["پیش‌فرض"] }])
    expect(product.variants).toHaveLength(1)
    expect(product.variants[0].options).toEqual({ "نوع": "پیش‌فرض" })
    expect(product.variants[0].manage_inventory).toBe(true)
    expect(product.variants[0].allow_backorder).toBe(false)
  })

  it("honours an explicit status", () => {
    const product = buildCreateProductInput(row({ status: "published" }), DEFAULTS) as any
    expect(product.status).toBe("published")
  })

  it("honours an explicit handle", () => {
    const product = buildCreateProductInput(row({ handle: "my-handle" }), DEFAULTS) as any
    expect(product.handle).toBe("my-handle")
  })

  it("G61-S3 — never writes prices on create (bulk pricing goes through cost?apply=1)", () => {
    const product = buildCreateProductInput(row(), DEFAULTS) as any
    expect(product.variants[0].prices).toBeUndefined()
    expect(product.variants[0].price).toBeUndefined()
    expect(JSON.stringify(product.variants[0])).not.toContain("irr")
  })

  it("another price_toman sent by a legacy client is silently ignored (no prices key)", () => {
    // price_toman is stripped by zod (it is no longer part of the schema).
    const legacy = { ...row(), price_toman: 120000 } as any
    const product = buildCreateProductInput(legacy, DEFAULTS) as any
    expect(product.variants[0].prices).toBeUndefined()
  })

  it("buildVariantUpdate never carries prices — even when a legacy price is present", () => {
    const legacy = { ...row({ sku: "SKU-1" }), price_toman: 120000 } as any
    const update = buildVariantUpdate(legacy, "variant_1")
    expect(update.prices).toBeUndefined()
    expect(update.sku).toBe("SKU-1")
    expect(Object.keys(update)).toEqual(["id", "sku"])
  })

  it("maps content fields onto the EXACT metadata keys the storefront reads", () => {
    const metadata = buildProductMetadata(
      row({
        brand: "بوش",
        meta_title: "عنوان سئو",
        meta_description: "توضیح سئو",
        pros: ["کم‌مصرف"],
        key_features: ["موتور اینورتر"],
      })
    )
    expect(metadata.brand).toBe("بوش")
    expect(metadata.meta_title).toBe("عنوان سئو")
    expect(metadata.meta_description).toBe("توضیح سئو")
    expect(metadata.pros).toEqual(["کم‌مصرف"])
    expect(metadata.key_features).toEqual(["موتور اینورتر"])
    // dedupe token persisted for idempotent re-create
    expect(metadata.bulk_client_key).toBe("ck_1")
  })

  it("never invents keys the caller did not send", () => {
    const metadata = buildProductMetadata(row())
    expect(metadata.brand).toBeUndefined()
    expect(metadata.meta_title).toBeUndefined()
    expect(Object.keys(metadata)).toEqual(["bulk_client_key"])
  })
})

describe("update payload is sparse (only the provided fields)", () => {
  it("includes only keys the caller sent, merging metadata", () => {
    const update = buildUpdateInput(
      row({ title: "عنوان جدید", meta_title: "سئو جدید" }),
      { sale_percents: { v1: 10 }, brand: "قدیمی" }
    )
    expect(update.title).toBe("عنوان جدید")
    expect(update.handle).toBeUndefined()
    expect(update.status).toBeUndefined()
    expect(update.description).toBeUndefined()
    // metadata merged — unrelated keys survive, content overwritten
    expect((update.metadata as any).sale_percents).toEqual({ v1: 10 })
    expect((update.metadata as any).meta_title).toBe("سئو جدید")
    // create-time dedupe token must never be rewritten by an update
    expect((update.metadata as any).bulk_client_key).toBeUndefined()
  })

  it("a title-only edit produces exactly { title }", () => {
    const update = buildUpdateInput(row({ title: "فقط عنوان" }), null)
    expect(Object.keys(update)).toEqual(["title"])
  })
})

describe("computeCompleteness", () => {
  it("reports 100% with no missing keys when every requirement is met", () => {
    const c = computeCompleteness({
      title: "x",
      hasCategory: true,
      hasPrice: true,
      hasImage: true,
      hasDescription: true,
    })
    expect(c.percent).toBe(100)
    expect(c.missing).toEqual([])
  })

  it("lists exactly the missing requirements", () => {
    const c = computeCompleteness({
      title: "x",
      hasCategory: false,
      hasPrice: true,
      hasImage: false,
      hasDescription: false,
    })
    expect(c.missing).toEqual(["category", "image", "description"])
    expect(c.percent).toBe(40)
  })
})


describe("resolveBulkProductDefaults", () => {
  it("resolves the single sales channel / shipping profile / stock location", async () => {
    const defaults = await resolveBulkProductDefaults(makeScope({}))
    expect(defaults).toEqual(DEFAULTS)
  })

  it("throws DEFAULTS_UNRESOLVED when the environment is ambiguous", async () => {
    const scope = makeScope({})
    const ambiguous = {
      resolve: (key: string) => {
        const svc = (scope as any).resolve(key)
        if (key === Modules.STOCK_LOCATION) {
          return { listStockLocations: async () => [{ id: "a" }, { id: "b" }] }
        }
        return svc
      },
    }
    await expect(resolveBulkProductDefaults(ambiguous)).rejects.toThrow(
      PRODUCT_ERRORS.defaultsUnresolved
    )
  })
})

describe("validateBulkProductRows — dry-run core (ZERO writes)", () => {
  it("validates a create row without writing anything", async () => {
    const scope = makeScope({})
    const out = await validateBulkProductRows(scope, [row()])
    expect(out.errors).toHaveLength(0)
    expect(out.ok).toHaveLength(1)
    expect(out.ok[0].action).toBe("create")
    expect(out.ok[0].handle).toMatch(/^[\u0600-\u06FFa-z0-9-]+$/)
    expect(mockRun).not.toHaveBeenCalled()
  })

  it("validates an update row and surfaces STALE_ROW on a timestamp mismatch", async () => {
    const scope = makeScope({
      products: [
        { id: "prod_1", handle: "h1", metadata: {}, updated_at: "2026-01-01T00:00:00.000Z" },
      ],
    })
    const fresh = await validateBulkProductRows(scope, [
      row({ product_id: "prod_1", expected_updated_at: "2026-01-01T00:00:00.000Z" }),
    ])
    expect(fresh.ok[0].action).toBe("update")

    const stale = await validateBulkProductRows(scope, [
      row({ product_id: "prod_1", expected_updated_at: "2026-02-02T00:00:00.000Z" }),
    ])
    expect(stale.ok).toHaveLength(0)
    expect(stale.errors[0].code).toBe(PRODUCT_ERRORS.staleRow)
  })

  it("PRODUCT_NOT_FOUND for an unknown update target", async () => {
    const out = await validateBulkProductRows(makeScope({}), [row({ product_id: "prod_x" })])
    expect(out.errors[0].code).toBe(PRODUCT_ERRORS.productNotFound)
  })

  it("HANDLE_TAKEN when the handle belongs to a different product", async () => {
    const scope = makeScope({
      products: [
        { id: "prod_1", handle: "taken", metadata: {}, updated_at: "2026-01-01T00:00:00.000Z" },
      ],
    })
    const out = await validateBulkProductRows(scope, [row({ handle: "taken" })])
    expect(out.ok).toHaveLength(0)
    expect(out.errors[0].code).toBe(PRODUCT_ERRORS.handleTaken)
  })

  it("SKU_TAKEN when the sku already exists on another product", async () => {
    const scope = makeScope({
      variants: [{ id: "variant_1", sku: "SKU-DUP", product_id: "prod_other" }],
    })
    const out = await validateBulkProductRows(scope, [row({ sku: "SKU-DUP" })])
    expect(out.ok).toHaveLength(0)
    expect(out.errors[0].code).toBe(PRODUCT_ERRORS.skuTaken)
  })
})


describe("validateBulkProductRows — dedupe within the batch", () => {
  it("in-batch duplicate handle -> DUPLICATE_HANDLE_IN_BATCH on the second row", async () => {
    const out = await validateBulkProductRows(makeScope({}), [
      row({ client_key: "a", handle: "same-handle" }),
      row({ client_key: "b", handle: "same-handle" }),
    ])
    expect(out.ok).toHaveLength(1)
    expect(out.ok[0].client_key).toBe("a")
    expect(out.errors[0].code).toBe(PRODUCT_ERRORS.duplicateHandleInBatch)
    expect(out.errors[0].index).toBe(1)
  })

  it("in-batch duplicate sku -> DUPLICATE_SKU_IN_BATCH on the second row", async () => {
    const out = await validateBulkProductRows(makeScope({}), [
      row({ client_key: "a", handle: "h-a", sku: "SKU-SAME" }),
      row({ client_key: "b", handle: "h-b", sku: "SKU-SAME" }),
    ])
    expect(out.ok).toHaveLength(1)
    expect(out.errors[0].code).toBe(PRODUCT_ERRORS.duplicateSkuInBatch)
  })

  it("CATEGORY_NOT_FOUND when a category id does not exist", async () => {
    const out = await validateBulkProductRows(makeScope({ categories: [] }), [
      row({ category_ids: ["pcat_missing"] }),
    ])
    expect(out.errors[0].code).toBe(PRODUCT_ERRORS.categoryNotFound)
  })

  it("accepts a row whose categories all exist", async () => {
    const out = await validateBulkProductRows(makeScope({ categories: [{ id: "pcat_1" }] }), [
      row({ category_ids: ["pcat_1"] }),
    ])
    expect(out.errors).toHaveLength(0)
    expect(out.ok).toHaveLength(1)
  })

  it("idempotent re-create: same client_key + existing handle -> already_exists", async () => {
    const scope = makeScope({
      products: [
        {
          id: "prod_existing",
          handle: "my-handle",
          metadata: { bulk_client_key: "ck_1" },
          updated_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    })
    const out = await validateBulkProductRows(scope, [row({ handle: "my-handle" })])
    expect(out.errors).toHaveLength(0)
    expect(out.ok[0].action).toBe("already_exists")
    expect(out.ok[0].product_id).toBe("prod_existing")
  })
})

describe("applyBulkProductRows — per-product atomicity + partial success", () => {
  it("creates a product through createProductsWorkflow", async () => {
    mockRun.mockResolvedValueOnce({
      result: [{ id: "prod_new", variants: [{ id: "variant_new" }] }],
    })
    const scope = makeScope({})
    const rows = [row()]
    const validation = await validateBulkProductRows(scope, rows)
    const applied = await applyBulkProductRows(scope, rows, validation.ok, DEFAULTS)
    expect(applied.created).toEqual([
      { client_key: "ck_1", product_id: "prod_new", already_exists: false },
    ])
    expect(applied.updated).toHaveLength(0)
    expect(applied.failed).toHaveLength(0)
    expect(mockRun).toHaveBeenCalledTimes(1)
  })

  it("G61-S3 — the CREATE workflow input carries NO prices (bulk create never prices)", async () => {
    mockRun.mockResolvedValueOnce({
      result: [{ id: "prod_new", variants: [{ id: "variant_new" }] }],
    })
    const legacy = { ...row(), price_toman: 999999 } as any // legacy client field
    const scope = makeScope({})
    const rows = [legacy]
    const validation = await validateBulkProductRows(scope, rows)
    const applied = await applyBulkProductRows(scope, rows, validation.ok, DEFAULTS)
    expect(applied.created).toHaveLength(1)
    const runInput = (mockRun.mock.calls[0][0] as any)?.input ?? mockRun.mock.calls[0][0]
    const serialized = JSON.stringify(runInput)
    expect(serialized).not.toContain("price")
    expect(serialized).not.toContain("irr")
    expect(serialized).not.toContain("amount")
  })

  it("hasVariantEdits ignores prices — a legacy price_toman-only row has no variant edits", () => {
    const legacy = row({ sku: undefined, manage_inventory: undefined, allow_backorder: undefined })
    expect(hasVariantEdits({ ...legacy, price_toman: 120000 } as any)).toBe(false)
    expect(hasVariantEdits({ ...legacy, sku: "SKU" })).toBe(true)
  })

  it("keeps an existing product (already_exists) without any workflow write", async () => {
    const scope = makeScope({
      products: [
        {
          id: "prod_existing",
          handle: "my-handle",
          metadata: { bulk_client_key: "ck_1" },
          updated_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    })
    const rows = [row({ handle: "my-handle" })]
    const validation = await validateBulkProductRows(scope, rows)
    const applied = await applyBulkProductRows(scope, rows, validation.ok, DEFAULTS)
    expect(applied.created).toEqual([
      { client_key: "ck_1", product_id: "prod_existing", already_exists: true },
    ])
    expect(mockRun).not.toHaveBeenCalled()
  })

  it("updates a product through updateProductsWorkflow", async () => {
    mockRun.mockResolvedValueOnce({ result: [{ id: "prod_1" }] })
    const scope = makeScope({
      products: [
        { id: "prod_1", handle: "h1", metadata: {}, updated_at: "2026-01-01T00:00:00.000Z" },
      ],
      // G61-S3b — a real catalogue product is single-variant; the update guard
      // requires exactly ONE variant.
      variants: [{ id: "variant_1", product_id: "prod_1" }],
    })
    const rows = [row({ product_id: "prod_1", title: "عنوان جدید" })]
    const validation = await validateBulkProductRows(scope, rows)
    const applied = await applyBulkProductRows(scope, rows, validation.ok, DEFAULTS)
    expect(applied.updated).toEqual([{ client_key: "ck_1", product_id: "prod_1" }])
    expect(applied.created).toHaveLength(0)
    expect(mockRun).toHaveBeenCalledTimes(1)
  })

  it("G61-S3b — a 2-variant product -> VARIANT_COUNT_UNSUPPORTED, ZERO writes (never pick variants[0])", async () => {
    const scope = makeScope({
      products: [
        { id: "prod_1", handle: "h1", metadata: {}, updated_at: "2026-01-01T00:00:00.000Z" },
      ],
      variants: [
        { id: "variant_1", sku: "S1", product_id: "prod_1" },
        { id: "variant_2", sku: "S2", product_id: "prod_1" },
      ],
    })
    const rows = [row({ product_id: "prod_1", title: "عنوان جدید", sku: "SKU-NEW" })]
    const validation = await validateBulkProductRows(scope, rows)
    expect(validation.ok).toHaveLength(1)
    expect(validation.ok[0].action).toBe("update")

    const applied = await applyBulkProductRows(scope, rows, validation.ok, DEFAULTS)

    expect(applied.updated).toHaveLength(0)
    expect(applied.failed).toEqual([
      expect.objectContaining({
        client_key: "ck_1",
        code: PRODUCT_ERRORS.variantCountUnsupported,
      }),
    ])
    // The guard sits BEFORE every write: no product/variant/stock workflow runs.
    expect(mockRun).not.toHaveBeenCalled()
  })

  it("reports per-row failures without aborting the rest of the batch", async () => {
    mockRun
      .mockResolvedValueOnce({ result: [{ id: "prod_ok", variants: [] }] })
      .mockRejectedValueOnce(new Error("handle already exists"))
    const scope = makeScope({})
    const rows = [
      row({ client_key: "a", handle: "h-a" }),
      row({ client_key: "b", handle: "h-b" }),
    ]
    const validation = await validateBulkProductRows(scope, rows)
    const applied = await applyBulkProductRows(scope, rows, validation.ok, DEFAULTS)
    expect(applied.created).toHaveLength(1)
    expect(applied.created[0].product_id).toBe("prod_ok")
    expect(applied.failed).toHaveLength(1)
    expect(applied.failed[0]).toMatchObject({ client_key: "b", code: PRODUCT_ERRORS.handleTaken })
  })
})


describe("validateBulkProductRows — update rows without an explicit handle", () => {
  it("never trips a handle check (the handle is unchanged)", async () => {
    const scope = makeScope({
      products: [
        {
          id: "prod_1",
          handle: "existing-handle",
          metadata: {},
          updated_at: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "prod_2",
          handle: "some-other-handle",
          metadata: {},
          updated_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    })
    const out = await validateBulkProductRows(scope, [
      row({ product_id: "prod_1", title: "some other handle" }),
    ])
    expect(out.errors).toHaveLength(0)
    expect(out.ok[0].action).toBe("update")
    expect(out.ok[0].handle).toBe("existing-handle")
  })

  it("still flags a handle CHANGE that collides with a different product", async () => {
    const scope = makeScope({
      products: [
        {
          id: "prod_1",
          handle: "existing-handle",
          metadata: {},
          updated_at: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "prod_2",
          handle: "other-handle",
          metadata: {},
          updated_at: "2026-01-01T00:00:00.000Z",
        },
      ],
    })
    const out = await validateBulkProductRows(scope, [
      row({ product_id: "prod_1", handle: "other-handle" }),
    ])
    expect(out.errors[0].code).toBe(PRODUCT_ERRORS.handleTaken)
  })
})

