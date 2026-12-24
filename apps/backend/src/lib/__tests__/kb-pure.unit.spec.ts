import {
  buildSearchText,
  computeContentHash,
  normalizeFa,
  normalizeFaEntries,
  normalizeFaList,
} from "../kb/pure"

describe("normalizeFa (K1)", () => {
  it("returns an empty string for null and undefined", () => {
    expect(normalizeFa(null)).toBe("")
    expect(normalizeFa(undefined)).toBe("")
    expect(normalizeFa("")).toBe("")
  })

  it("trims and collapses whitespace runs", () => {
    expect(normalizeFa("  شامپو   ضدشوره  ")).toBe("شامپو ضدشوره")
    expect(normalizeFa("a\n\t b")).toBe("a b")
  })

  it("converts Arabic yeh and kaf to their Persian forms", () => {
    expect(normalizeFa("كريم")).toBe("کریم")
    expect(normalizeFa("کریم")).toBe("کریم")
  })

  it("converts Arabic and Persian digits to ASCII digits", () => {
    expect(normalizeFa("۳۰۰ میل")).toBe("300 میل")
    expect(normalizeFa("٣٠٠ میل")).toBe("300 میل")
  })

  it("removes zero-width characters", () => {
    expect(normalizeFa("شامپو\u200B ضدشوره")).toBe("شامپو ضدشوره")
    expect(normalizeFa("شامپو\uFEFF ضدشوره")).toBe("شامپو ضدشوره")
  })

  it("is idempotent", () => {
    const once = normalizeFa("كريم ۳۰۰")
    expect(normalizeFa(once)).toBe(once)
  })
})

describe("normalizeFaList (K1)", () => {
  it("returns an empty array for null, undefined and non-arrays", () => {
    expect(normalizeFaList(null)).toEqual([])
    expect(normalizeFaList(undefined)).toEqual([])
    expect(normalizeFaList("x" as unknown as string[])).toEqual([])
  })

  it("drops empty entries and removes duplicates while keeping the order", () => {
    expect(
      normalizeFaList(["مو", "  ", "شامپو", "مو", "Mo"])
    ).toEqual(["مو", "شامپو", "Mo"])
  })
})

describe("normalizeFaEntries (K1)", () => {
  it("normalizes question and answer and drops empty entries", () => {
    const result = normalizeFaEntries([
      { question: "  این شامپو  برای چه مویی است؟ ", answer: "برای همه" },
      { question: "", answer: "" },
      { question: "   ", answer: "پاسخ" },
      null,
    ])

    expect(result).toEqual([
      { question: "این شامپو برای چه مویی است؟", answer: "برای همه" },
      { question: "", answer: "پاسخ" },
    ])
  })

  it("accepts a raw string as a single answer", () => {
    expect(normalizeFaEntries("  کرم ضدشوره  ")).toEqual([
      { question: "", answer: "کرم ضدشوره" },
    ])
  })

  it("returns an empty array for null and non-array objects", () => {
    expect(normalizeFaEntries(null)).toEqual([])
    expect(normalizeFaEntries({ question: "a" })).toEqual([])
  })
})

describe("buildSearchText (K1)", () => {
  it("joins the searchable fields with a single space", () => {
    const text = buildSearchText({
      title: "شامپو ضدشوره",
      body: "برای موی چرب",
      brand: "لدورا",
    })

    expect(text).toBe("شامپو ضدشوره برای موی چرب لدورا")
  })

  it("includes categories, tags, fa and attributes", () => {
    const text = buildSearchText({
      title: "شامپو",
      categories: ["مراقبت مو"],
      tags: ["ضدشوره"],
      fa: [{ question: "برای چه کسانی؟", answer: "موی چرب" }],
      attributes: { hair_type: "چرب", key_ingredients: ["سدر", "حنا"] },
    })

    expect(text).toContain("مراقبت مو")
    expect(text).toContain("ضدشوره")
    expect(text).toContain("برای چه کسانی؟")
    expect(text).toContain("موی چرب")
    expect(text).toContain("hair_type چرب")
    expect(text).toContain("key_ingredients سدر")
  })

  it("is stable for the same input (deterministic field order)", () => {
    const input = {
      title: "شامپو",
      body: "توضیح",
      tags: ["a", "b"],
      fa: [{ question: "q", answer: "a" }],
    }

    expect(buildSearchText(input)).toBe(buildSearchText(input))
  })

  it("returns an empty string when nothing is searchable", () => {
    expect(buildSearchText({ title: null, body: "  " })).toBe("")
  })
})

describe("computeContentHash (K1)", () => {
  it("returns a 64 character hex sha256", async () => {
    const hash = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "شامپو ضدشوره",
    })

    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it("is deterministic for the same payload", async () => {
    const a = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "شامپو ضدشوره",
    })
    const b = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "شامپو ضدشوره",
    })

    expect(a).toBe(b)
  })

  it("ignores cosmetic differences (whitespace, Arabic yeh/kaf, digits)", async () => {
    const a = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "شامپو ضدشوره ۳۰۰",
    })
    const b = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "  شامپو   ضدشوره  300  ",
    })

    expect(a).toBe(b)
  })

  it("changes when the searchable text changes", async () => {
    const a = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "شامپو ضدشوره",
    })
    const b = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "شامپو ضدجوش",
    })

    expect(a).not.toBe(b)
  })

  it("changes when the source identity changes", async () => {
    const a = await computeContentHash({
      source: "product",
      sourceId: "prod_1",
      searchText: "شامپو",
    })
    const b = await computeContentHash({
      source: "product",
      sourceId: "prod_2",
      searchText: "شامپو",
    })
    const c = await computeContentHash({
      source: "manual",
      sourceId: "prod_1",
      searchText: "شامپو",
    })

    expect(a).not.toBe(b)
    expect(a).not.toBe(c)
  })
})
