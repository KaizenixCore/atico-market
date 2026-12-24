/**
 * G63-TOROB-4-IMG — تست‌های واحد toTorobImageUrl / toTorobImageLinks.
 */
import { toTorobImageUrl, toTorobImageLinks } from "../image-url"

const BASE = "https://api.aticomarket.com"

describe("toTorobImageUrl", () => {
  it("null/خالی → \"\" (حذف از لیست)", () => {
    expect(toTorobImageUrl(null, BASE)).toBe("")
    expect(toTorobImageUrl("", BASE)).toBe("")
    expect(toTorobImageUrl("   ", BASE)).toBe("")
    expect(toTorobImageUrl(undefined, BASE)).toBe("")
  })

  it("فاصله و آپوستروف → percent-encoded", () => {
    expect(toTorobImageUrl("https://api.aticomarket.com/static/1790252478971-Untitled design.png", BASE)).toBe(
      "https://api.aticomarket.com/static/1790252478971-Untitled%20design.png"
    )
  })

  it("نام فارسی → percent-encoded (غیر ASCII حذف نمی‌شود، encode می‌شود)", () => {
    expect(toTorobImageUrl("https://api.aticomarket.com/static/عکس-محصول.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/%D8%B9%DA%A9%D8%B3-%D9%85%D8%AD%D8%B5%D9%88%D9%84.webp"
    )
  })

  it("لینک از-قبل encode‌شده → double-encode نمی‌شود", () => {
    // decode(%27) → ' و encode دوباره → %27 (آپوستروف همیشه %27 می‌ماند)؛
    // یعنی decode+encode یک بار → شکل canonical. %20 نیز همین‌طور → %20.
    const raw = "https://api.aticomarket.com/static/1791244799328-L%27DORA%20HERBAL.webp"
    expect(toTorobImageUrl(raw, BASE)).toBe(
      "https://api.aticomarket.com/static/1791244799328-L%27DORA%20HERBAL.webp"
    )
    // دو بار اعمال helper → نتیجه یکسان (idempotent واقعی)
    const once = toTorobImageUrl(raw, BASE)
    expect(toTorobImageUrl(once, BASE)).toBe(once)
  })

  it("آپوستروف خام → encode می‌شود (برای انتقال امن همیشه %27)", () => {
    // encodeURIComponent آپوستروف را encode نمی‌کند (RFC 3986 sub-delim)؛
    // ولی برخی کلاینت‌ها URL را در محل ' می‌برند → همیشه %27 می‌شود.
    expect(toTorobImageUrl("https://api.aticomarket.com/static/L'DORA.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/L%27DORA.webp"
    )
  })

  it("double-encode ذخیره‌شده (%C3%A2%C2%80%C2%99) → یک decode+encode idempotent", () => {
    const raw = "https://api.aticomarket.com/static/1791243098334-L%C3%A2%C2%80%C2%99DORA%20HERBAL.webp"
    // decode یک بار → کاراکترهای یونیکد → encode یک بار → همان شکل canonical
    expect(toTorobImageUrl(raw, BASE)).toBe(raw)
  })

  it("لینک نسبی → مطلق روی base", () => {
    expect(toTorobImageUrl("/static/123-foo.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/123-foo.webp"
    )
    expect(toTorobImageUrl("static/123-foo.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/123-foo.webp"
    )
  })

  it("backslash → اسلش", () => {
    expect(toTorobImageUrl("\\static\\123-foo.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/123-foo.webp"
    )
    expect(toTorobImageUrl("https://api.aticomarket.com\\static\\foo.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/foo.webp"
    )
  })

  it("javascript: → حذف", () => {
    expect(toTorobImageUrl("javascript:alert(1)", BASE)).toBe("")
  })

  it("scheme غیر http → حذف", () => {
    expect(toTorobImageUrl("ftp://example.com/a.png", BASE)).toBe("")
    expect(toTorobImageUrl("data:image/png;base64,AAA", BASE)).toBe("")
  })

  it("نسبی بدون base → حذف", () => {
    expect(toTorobImageUrl("/static/a.webp", "")).toBe("")
  })

  it("hash حذف می‌شود", () => {
    expect(toTorobImageUrl("https://api.aticomarket.com/static/a.webp?v=1#frag", BASE)).toBe(
      "https://api.aticomarket.com/static/a.webp?v=1"
    )
  })

  it("الحاق تکراری دامنه رخ نمی‌دهد (لینک مطلق دست‌نخورده)", () => {
    expect(toTorobImageUrl("https://api.aticomarket.com/static/a.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/a.webp"
    )
  })

  it("کاراکتر کنترلی (newline) → URL parser آن را حذف می‌کند (WHATWG)", () => {
    // طبق WHATWG، tab/newline در داخل URL هنگام parse کنار گذاشته می‌شود؛
    // نتیجه یک URL تمیز بدون کاراکتر کنترلی است.
    expect(toTorobImageUrl("https://api.aticomarket.com/static/a\nb.webp", BASE)).toBe(
      "https://api.aticomarket.com/static/ab.webp"
    )
  })
})

describe("toTorobImageLinks", () => {
  it("ترتیب حفظ می‌شود و نامعتبرها حذف می‌شوند", () => {
    const out = toTorobImageLinks(
      [
        "https://api.aticomarket.com/static/b.webp",
        "javascript:alert(1)",
        "https://api.aticomarket.com/static/a.webp",
        null,
        "",
      ],
      BASE
    )
    expect(out).toEqual([
      "https://api.aticomarket.com/static/b.webp",
      "https://api.aticomarket.com/static/a.webp",
    ])
  })

  it("dedupe می‌شود (حتی اگر نسخهٔ نسبی و مطلق یکی باشند)", () => {
    const out = toTorobImageLinks(
      ["/static/a.webp", "https://api.aticomarket.com/static/a.webp"],
      BASE
    )
    expect(out).toEqual(["https://api.aticomarket.com/static/a.webp"])
  })

  it("آرایهٔ خالی → خالی", () => {
    expect(toTorobImageLinks([], BASE)).toEqual([])
    expect(toTorobImageLinks(null as any, BASE)).toEqual([])
  })
})
