import {
  rankRelatedProducts,
  tierOf,
  SCORE_DIRECT_CATEGORY,
  SCORE_SHARED_ANCESTOR_LEVEL,
  SCORE_BRAND,
  SCORE_SHARED_FEATURE,
  SCORE_IN_STOCK,
  SCORE_MERCHANDISED,
  type RankableProduct,
  type RankInput,
} from "../related-ranking"

// Mirrors the real two-level dataset: root depth = 1, leaf depth = 2.
const SOURCE_DEPTHS = new Map<string, number>([
  ["washing-machines", 2],
  ["major-appliances", 1],
])
const SOURCE_MAX = 2
const SOURCE_ID = "prod_univa_wm"

function product(
  overrides: Partial<RankableProduct> & { id: string }
): RankableProduct {
  return { categories: [], tags: [], metadata: {}, ...overrides }
}

function input(
  overrides: Partial<RankInput> & { candidates: RankableProduct[] }
): RankInput {
  return {
    sourceId: SOURCE_ID,
    sourceCategoryDepths: SOURCE_DEPTHS,
    sourceMaxDepth: SOURCE_MAX,
    ...overrides,
  }
}

describe("related ranking eligibility (C5 Part A)", () => {
  it("same brand, different department -> excluded (brand never creates eligibility)", () => {
    const sameBrandTv = product({
      id: "tv_oled",
      categories: [{ id: "televisions" }], // tv category is on the other branch
      metadata: { brand: "Univa" },
    })
    const res = rankRelatedProducts(
      input({ sourceBrand: "Univa", candidates: [sameBrandTv] })
    )
    expect(res).toEqual([])
  })

  it("shared root/shallow ancestor only -> excluded", () => {
    // Candidate shares only the root-level category major-appliances (depth 1).
    const appliance = product({ id: "dishwasher", categories: [{ id: "major-appliances" }] })
    const res = rankRelatedProducts(input({ candidates: [appliance] }))
    expect(res).toEqual([])
  })

  it("Tier 1 ranked above Tier 2; brand bonus cannot jump tiers", () => {
    const srcDepths = new Map<string, number>([
      ["leafA", 3],
      ["midB", 2],
    ])
    const tier1 = product({ id: "t1", categories: [{ id: "leafA" }] })
    const tier2Brand = product({
      id: "t2b",
      categories: [{ id: "midB" }],
      metadata: { brand: "SameBrand" },
    })
    const res = rankRelatedProducts({
      sourceId: SOURCE_ID,
      sourceCategoryDepths: srcDepths,
      sourceMaxDepth: 3,
      sourceBrand: "SameBrand",
      candidates: [tier2Brand, tier1],
    })
    expect(res[0].productId).toBe("t1")
    expect(res[0].tier).toBe(1)
    expect(res[1].tier).toBe(2)
  })

  it("insufficient candidates -> shorter list, no padding", () => {
    const only = product({ id: "only", categories: [{ id: "washing-machines" }] })
    const unrelatedTv = product({ id: "tv", categories: [{ id: "televisions" }] })
    const res = rankRelatedProducts(
      input({ candidates: [only, unrelatedTv, product({ id: "x", categories: [] })] })
    )
    expect(res.length).toBe(1)
    expect(res[0].productId).toBe("only")
  })

  it("source product is always excluded", () => {
    const res = rankRelatedProducts(
      input({
        candidates: [
          product({ id: SOURCE_ID, categories: [{ id: "washing-machines" }] }),
          product({ id: "other_wm", categories: [{ id: "washing-machines" }] }),
        ],
      })
    )
    expect(res.map((r) => r.productId)).toEqual(["other_wm"])
  })

  it("deduplicates repeated candidates", () => {
    const a = product({ id: "wm_a", categories: [{ id: "washing-machines" }] })
    const res = rankRelatedProducts(input({ candidates: [a, a, a] }))
    expect(res.length).toBe(1)
  })

  it("hybrid manual selections (excludeIds) are never auto-returned", () => {
    const manual = product({ id: "manual_pick", categories: [{ id: "washing-machines" }] })
    const auto = product({ id: "auto_pick", categories: [{ id: "washing-machines" }] })
    const res = rankRelatedProducts(
      input({ excludeIds: ["manual_pick"], candidates: [manual, auto] })
    )
    expect(res.map((r) => r.productId)).toEqual(["auto_pick"])
  })

  it("brand bonus applies only inside a qualifying tier", () => {
    const brandWm = product({
      id: "wm_brand",
      categories: [{ id: "washing-machines" }],
      metadata: { brand: "Univa" },
    })
    const otherWm = product({ id: "wm_other", categories: [{ id: "washing-machines" }] })
    const res = rankRelatedProducts(
      input({ sourceBrand: "Univa", candidates: [otherWm, brandWm] })
    )
    const base = SCORE_DIRECT_CATEGORY + SCORE_SHARED_ANCESTOR_LEVEL * 2
    expect(res[0].productId).toBe("wm_brand")
    expect(res[0].score).toBe(base + SCORE_BRAND)
    expect(res[1].score).toBe(base)
  })

  it("shared tags are capped at 3 and in-stock/merch add bonuses", () => {
    const tags = new Set(["قرمز", "بزرگ", "جدید"])
    const a = product({
      id: "a",
      categories: [{ id: "washing-machines" }],
      tags: [{ value: "قرمز" }, { value: "بزرگ" }, { value: "جدید" }, { value: "چهارم" }],
    })
    const b = product({
      id: "b",
      categories: [{ id: "washing-machines" }],
      tags: [{ value: "قرمز" }],
      inStock: true,
      metadata: { badge: { mode: "auto" } },
    })
    const res = rankRelatedProducts(input({ sourceTags: tags, candidates: [a, b] }))
    const base = SCORE_DIRECT_CATEGORY + SCORE_SHARED_ANCESTOR_LEVEL * 2
    const map = new Map(res.map((r) => [r.productId, r.score]))
    expect(map.get("a")).toBe(base + 3 * SCORE_SHARED_FEATURE)
    expect(map.get("b")).toBe(base + SCORE_SHARED_FEATURE + SCORE_IN_STOCK + SCORE_MERCHANDISED)
  })

  it("deterministic tie-break: created_at desc then id asc", () => {
    const res = rankRelatedProducts(
      input({
        candidates: [
          product({ id: "zzz", categories: [{ id: "washing-machines" }], created_at: "A" }),
          product({ id: "aaa", categories: [{ id: "washing-machines" }], created_at: "A" }),
          product({ id: "newest", categories: [{ id: "washing-machines" }], created_at: "Z" }),
        ],
      })
    )
    expect(res.map((r) => r.productId)).toEqual(["newest", "aaa", "zzz"])
  })

  it("no qualifying categories on source -> empty", () => {
    const src = new Map<string, number>([["root1", 1]])
    const res = rankRelatedProducts({
      sourceId: "src2",
      sourceCategoryDepths: src,
      sourceMaxDepth: 1,
      candidates: [product({ id: "x", categories: [{ id: "root1" }] })],
    })
    expect(res).toEqual([])
  })

  it("tierOf exposes eligibility tier 1/2/3 semantics", () => {
    const src = new Map<string, number>([
      ["L", 4],
      ["P", 3],
      ["G", 2],
    ])
    const in1: RankInput = {
      sourceId: "s",
      sourceCategoryDepths: src,
      sourceMaxDepth: 4,
      candidates: [],
    }
    expect(tierOf(in1, product({ id: "x", categories: [{ id: "L" }] }))).toBe(1)
    expect(tierOf(in1, product({ id: "x", categories: [{ id: "P" }] }))).toBe(2)
    expect(tierOf(in1, product({ id: "x", categories: [{ id: "G" }] }))).toBe(3)
    expect(tierOf(in1, product({ id: "x", categories: [{ id: "major-appliances" }] }))).toBeNull()
  })
})