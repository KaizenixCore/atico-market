/**
 * K2 — unit tests برای تابع خالص `buildProductDoc`.
 *
 * این تست‌ها هیچ DB و هیچ Medusa container نمی‌خواهند — فقط یک snapshot
 * ساده از محصول به‌عنوان ورودی.
 */
import {
  buildProductBody,
  buildProductDoc,
  buildProductSlug,
  type ProductDocInput,
} from "../kb/build-product-doc"

/** یک محصول نمونه (شامپو ضدشوره) با همان شکل metadata محصولات واقعی dev. */
const antiDandruffProduct: ProductDocInput = {
  id: "prod_test_001",
  title: "شامپو ضدشوره گیاهی لدورا هربال ۳۰۰ میلی‌لیتر",
  handle: "ldora-herbal-anti-dandruff-shampoo-300ml",
  subtitle: "کمک به کاهش شوره خشک و چرب",
  description: null,
  thumbnail: "/static/anti-dandruff.webp",
  status: "published",
  metadata: {
    short_description:
      "شامپو ضدشوره گیاهی برای انواع مو و شوره خشک و چرب معرفی شده است.",
    brand: "L’DORA HERBAL",
    brand_name: "L’DORA HERBAL",
    faq: [
      { question: "برای شوره خشک مناسب است؟", answer: "بله، هر دو نوع شوره." },
    ],
    pros: ["معرفی‌شده برای شوره خشک و چرب"],
    cons: ["بدون سولفات بودن تأیید نشده است"],
    key_features: ["حاوی عصاره‌های گیاهی"],
    highlights: [{ icon: "Layers", label: "کمک به کاهش شوره" }],
  },
  categories: [{ name: "شامپو مو", handle: "shampoo" }],
  tags: [{ value: "ضدشوره" }],
  sku: "AT-LDH-SH-AD-300",
  price_amount: 10530000,
  currency_code: "irr",
  stock_quantity: null,
  product_url:
    "http://localhost:8000/ir/products/ldora-herbal-anti-dandruff-shampoo-300ml",
}

describe("buildProductSlug (K2)", () => {
  it("prefixes the handle with product-", () => {
    expect(
      buildProductSlug({ id: "prod_1", handle: "my-shampoo" })
    ).toBe("product-my-shampoo")
  })

  it("falls back to the title when there is no handle", () => {
    expect(buildProductSlug({ id: "prod_1", title: "شامپو مو" })).toBe(
      "product-شامپو-مو"
    )
  })

  it("falls back to the id when there is neither handle nor title", () => {
    expect(buildProductSlug({ id: "prod_1" })).toBe("product-prod_1")
  })
})

describe("buildProductBody (K2)", () => {
  it("assembles the short description and the labelled sections", () => {
    const body = buildProductBody(antiDandruffProduct)

    expect(body).toContain("شامپو ضدشوره گیاهی برای انواع مو")
    expect(body).toContain("ویژگی‌های کلیدی:")
    expect(body).toContain("مزایا:")
    expect(body).toContain("معایب:")
    expect(body).toContain("نکات کلیدی:")
  })

  it("is empty when there is no content at all", () => {
    expect(
      buildProductBody({ id: "p", title: "t", metadata: null })
    ).toBe("")
  })
})

describe("buildProductDoc (K2)", () => {
  it("builds a product document from title + metadata", async () => {
    const doc = await buildProductDoc(antiDandruffProduct)

    expect(doc.source).toBe("product")
    expect(doc.source_id).toBe("prod_test_001")
    expect(doc.title).toBe("شامپو ضدشوره گیاهی لدورا هربال ۳۰۰ میلی‌لیتر")
    expect(doc.brand).toBe("L’DORA HERBAL")
    expect(doc.sku).toBe("AT-LDH-SH-AD-300")
    expect(doc.handle).toBe("ldora-herbal-anti-dandruff-shampoo-300ml")
    expect(doc.categories).toEqual(["شامپو مو"])
    expect(doc.tags).toEqual(["ضدشوره"])
    expect(doc.price_amount).toBe(10530000)
    expect(doc.currency_code).toBe("irr")
    expect(doc.stock_quantity).toBeNull()
  })

  it("normalizes the FAQ into question/answer entries", async () => {
    const doc = await buildProductDoc(antiDandruffProduct)

    expect(doc.fa).toEqual([
      { question: "برای شوره خشک مناسب است؟", answer: "بله، هر دو نوع شوره." },
    ])
  })

  it("extracts rule-based attributes and never guesses a missing one", async () => {
    const doc = await buildProductDoc(antiDandruffProduct)

    expect(doc.attributes.hair_type).toBeNull()
    expect(doc.attributes.concerns).toContain("شوره")
    expect(doc.attributes.skin_type).toBeNull()
  })

  it("builds a search_text that contains the title, brand and body", async () => {
    const doc = await buildProductDoc(antiDandruffProduct)

    expect(doc.search_text).toContain("شامپو ضدشوره گیاهی")
    expect(doc.search_text).toContain("L’DORA HERBAL")
    expect(doc.search_text.length).toBeGreaterThan(0)
  })

  it("produces a stable content_hash for the same input (idempotency)", async () => {
    const first = await buildProductDoc(antiDandruffProduct)
    const second = await buildProductDoc(antiDandruffProduct)

    expect(first.content_hash).toBe(second.content_hash)
    expect(first.content_hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it("produces a different content_hash when the content changes", async () => {
    const first = await buildProductDoc(antiDandruffProduct)
    const second = await buildProductDoc({
      ...antiDandruffProduct,
      title: "شامپو ضدشوره گیاهی ۵۰۰ میلی‌لیتر",
    })

    expect(first.content_hash).not.toBe(second.content_hash)
  })

  it("produces a different content_hash for a different product with the same text", async () => {
    const first = await buildProductDoc(antiDandruffProduct)
    const second = await buildProductDoc({
      ...antiDandruffProduct,
      id: "prod_test_002",
    })

    expect(first.content_hash).not.toBe(second.content_hash)
  })

  it("falls back to the product id when the title is empty", async () => {
    const doc = await buildProductDoc({
      id: "prod_empty_title",
      title: "",
      metadata: null,
    })

    expect(doc.title).toBe("prod_empty_title")
  })

  it("keeps a null price when no price was resolved", async () => {
    const doc = await buildProductDoc({
      ...antiDandruffProduct,
      price_amount: null,
      currency_code: null,
    })

    expect(doc.price_amount).toBeNull()
    expect(doc.currency_code).toBeNull()
  })
})
