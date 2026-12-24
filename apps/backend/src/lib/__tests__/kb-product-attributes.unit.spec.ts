/**
 * K2 — unit tests برای استخراج قاعده‌محور attributes (بدون AI).
 *
 * اصل تست: «اگر پیدا نشد null بماند» — هیچ مقداری نباید حدس زده شود.
 */
import {
  CONCERNS_DICTIONARY,
  HAIR_TYPE_DICTIONARY,
  SKIN_TYPE_DICTIONARY,
  containsKeyword,
  extractConcerns,
  extractHairType,
  extractProductAttributes,
  extractSkinType,
  matchDictionary,
  normalizeForMatch,
} from "../kb/product-attributes"

describe("normalizeForMatch (K2)", () => {
  it("returns an empty string for null and undefined", () => {
    expect(normalizeForMatch(null)).toBe("")
    expect(normalizeForMatch(undefined)).toBe("")
  })

  it("normalizes ZWNJ to a space so «شوره‌» matches «شوره»", () => {
    expect(normalizeForMatch("شوره\u200cخشک")).toBe("شوره خشک")
  })

  it("converts Arabic yeh/kaf to Persian forms", () => {
    expect(normalizeForMatch("كريم")).toBe("کریم")
  })

  it("converts Persian digits to ASCII", () => {
    expect(normalizeForMatch("۳۰۰")).toBe("300")
  })

  it("removes zero-width characters and diacritics", () => {
    expect(normalizeForMatch("شامپو\u200B ضدشوره")).toBe("شامپو ضدشوره")
    expect(normalizeForMatch("مُ ward")).toBe("م ward")
  })
})

describe("containsKeyword (K2)", () => {
  it("matches a keyword inside a longer text", () => {
    expect(containsKeyword("شامپو ضدشوره گیاهی", "شوره")).toBe(true)
  })

  it("does not match unrelated text", () => {
    expect(containsKeyword("کرم دست و صورت", "شوره")).toBe(false)
  })

  it("ignores keywords shorter than 3 characters", () => {
    expect(containsKeyword("موی چرب", "مو")).toBe(false)
  })

  it("ignores empty input", () => {
    expect(containsKeyword("", "شوره")).toBe(false)
    expect(containsKeyword("شوره", "")).toBe(false)
  })
})

describe("matchDictionary (K2)", () => {
  it("returns canonical values in dictionary order without duplicates", () => {
    const result = matchDictionary(
      "شامپو ضدشوره برای موهای خشک و آسیب‌دیده",
      CONCERNS_DICTIONARY
    )

    expect(result).toContain("شوره")
    expect(result).toContain("خشکی")
    expect(result).toContain("آسیب")
    expect(new Set(result).size).toBe(result.length)
  })

  it("returns an empty array when nothing matches", () => {
    expect(matchDictionary("کرم دست و صورت", HAIR_TYPE_DICTIONARY)).toEqual([])
  })
})

describe("extractHairType (K2)", () => {
  it("extracts «چرب» from an oily-hair shampoo title", () => {
    expect(
      extractHairType("شامپو گیاهی مناسب موهای چرب لدورا هربال ۳۰۰ میلی‌لیتر")
    ).toBe("چرب")
  })

  it("extracts «خشک» from a dry-hair shampoo title", () => {
    expect(
      extractHairType("شامپو گیاهی مناسب موهای خشک و آسیب‌دیده")
    ).toBe("خشک")
  })

  it("extracts «معمولی» from a normal-hair shampoo title", () => {
    expect(extractHairType("شامپو گیاهی مناسب موهای معمولی")).toBe("معمولی")
  })

  it("returns null when no hair-type keyword is present", () => {
    expect(extractHairType("کرم مرطوب‌کننده دست و صورت")).toBeNull()
    expect(extractHairType("")).toBeNull()
  })
})

describe("extractConcerns (K2)", () => {
  it("returns a list of concerns when several match", () => {
    const result = extractConcerns(
      "شامپو ضدشوره گیاهی، کمک به کاهش خارش و ریزش مو"
    )

    expect(result).not.toBeNull()
    expect(result).toContain("شوره")
  })

  it("returns null when nothing matches (nothing is guessed)", () => {
    expect(extractConcerns("کرم دست و صورت")).toBeNull()
  })
})

describe("extractSkinType (K2)", () => {
  it("extracts «معمولی» from «پوست نرمال و خشک»", () => {
    expect(extractSkinType("این کرم برای پوست نرمال و خشک معرفی شده")).toBe(
      "معمولی"
    )
  })

  it("extracts «حساس» from «پوست حساس»", () => {
    expect(extractSkinType("مناسب پوست حساس")).toBe("حساس")
  })

  it("returns null when no skin-type keyword is present", () => {
    expect(extractSkinType("شامپو ضدشوره")).toBeNull()
  })
})

describe("extractProductAttributes (K2)", () => {
  it("combines all three attributes from a corpus of texts", () => {
    const result = extractProductAttributes([
      "شامپو گیاهی مناسب موهای چرب",
      "کمک به کاهش شوره و کنترل چربی کف سر",
      "برای پوست نرمال و خشک",
    ])

    expect(result.hair_type).toBe("چرب")
    expect(result.concerns).toContain("شوره")
    expect(result.skin_type).toBe("معمولی")
  })

  it("returns nulls for an empty corpus (nothing is guessed)", () => {
    const result = extractProductAttributes([])

    expect(result.hair_type).toBeNull()
    expect(result.concerns).toBeNull()
    expect(result.skin_type).toBeNull()
  })

  it("ignores null and undefined entries", () => {
    const result = extractProductAttributes([
      null,
      undefined,
      "شامپو مناسب موهای خشک",
    ])

    expect(result.hair_type).toBe("خشک")
  })
})
