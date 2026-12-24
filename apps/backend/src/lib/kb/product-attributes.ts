/**
 * K2 — قاعده‌محور (بدون AI) استخراج attributes از عنوان و metadata محصول.
 *
 * اصل حاکم: «اگر پیدا نشد، null بماند» — هیچ چیزی حدس زده نمی‌شود.
 * هر attribute فقط وقتی پر می‌شود که یک کلیدواژهٔ صریح از دیکشنری در متن
 * (عنوان / subtitle / short_description / key_features / highlights / pros / cons)
 * پیدا شود. اگر فقط یکی از چند گزینهٔ یک خانواده (مثلاً نوع پوست) پیدا شود،
 * فقط همان یکی برگردانده می‌شود — نه بقیه.
 *
 * این فایل کاملاً خالص (pure) است: نه DB، نه Medusa، نه شبکه. تست unit
 * مستقیم روی همین توابع نوشته شده است.
 */

/** یک attribute استخراج‌شده: مقدار رشته‌ای یا null (null = پیدا نشد). */
export type ExtractedAttribute = string | null

/**
 * دیکشنری کلمات → مقدار canonical.
 *
 * هر ورودی: کلیدواژه‌هایی که در متن محصول ظاهر می‌شوند (با نرمال‌سازی
 * فارسی: ی/ک عربی → فارسی، ارقام فارسی → لاتین، فاصله‌ها فشرده).
 * خروجی: مقدار canonical که در `attributes` ذخیره می‌شود.
 */
export const HAIR_TYPE_DICTIONARY: ReadonlyArray<
  readonly [canonical: string, keywords: readonly string[]]
> = [
  ["چرب", ["موهای چرب", "موی چرب", "مخصوص موی چرب", "برای موی چرب"]],
  ["خشک", ["موهای خشک", "موی خشک", "مخصوص موی خشک", "برای موی خشک"]],
  [
    "آسیب‌دیده",
    ["موهای آسیب‌دیده", "موی آسیب‌دیده", "آسیب‌دیده", "موهای رنگ‌شده", "موی رنگ‌شده"],
  ],
  ["معمولی", ["موهای معمولی", "موی معمولی", "مخصوص موی معمولی", "برای موی معمولی"]],
]

/** دیکشنری مشکلات (concerns) — هر match یک concern. */
export const CONCERNS_DICTIONARY: ReadonlyArray<
  readonly [canonical: string, keywords: readonly string[]]
> = [
  ["شوره", ["شوره", "پوسته پوسته", "پوسته‌پوسته", "خارش کف سر"]],
  ["ریزش", ["ریزش", "کم‌پشتی", "کم پشتی", "رویش مجدد", "ضخامت تار"]],
  ["خشکی", ["خشکی", "خشک", "کدر", "وز", "زبر"]],
  ["آسیب", ["آسیب‌دیده", "آسیب دیده", "ترمیم"]],
  ["چربی", ["چربی کف سر", "کنترل چربی", "چربی مو", "متعادل کردن چربی"]],
  ["حساسیت", ["حساس", "التهاب", "تسکین", "قرمزی"]],
  ["جوش", ["جوش", "آکنه"]],
  ["لک", ["لک", "تیرگی", "روشن کننده", "روشن‌کننده"]],
  ["چروک", ["چروک", "چین چروک"]],
]

/** دیکشنری نوع پوست. */
export const SKIN_TYPE_DICTIONARY: ReadonlyArray<
  readonly [canonical: string, keywords: readonly string[]]
> = [
  ["چرب", ["پوست چرب", "پوست چربه"]],
  ["خشک", ["پوست خشک", "پوست خشکه"]],
  ["معمولی", ["پوست نرمال", "پوست معمولی", "نرمال"]],
  ["حساس", ["پوست حساس"]],
  ["ترکیبی", ["پوست ترکیبی", "پوست مختلط"]],
]


/**
 * نرمال‌سازی متن برای تطبیق کلیدواژه.
 *
 * علاوه بر نرمال‌سازی K1 (ی/ک، ارقام، zero-width) اینجا نیم‌فاصله (ZWNJ)
 * و فاصلهٔ معمولی یکسان می‌شوند، چون در متن فارسی «شوره» گاهی «شوره‌» یا
 * «شوره » نوشته می‌شود. اعراب حذف می‌شود ولی «ی» حذف نمی‌شود چون ممکن
 * است بخشی از کلمه باشد.
 */
export function normalizeForMatch(input: string | null | undefined): string {
  if (input === null || input === undefined) {
    return ""
  }

  return String(input)
    // ⚠️ بازهٔ zero-width اینجا U+200C (ZWNJ) را شامل نمی‌شود: نیم‌فاصله باید
    // به فاصلهٔ معمولی تبدیل شود، نه اینکه حذف شود (وگرنه «شوره‌خشک» به
    // «شورهخشک» تبدیل می‌شود و تطبیق کلیدواژه می‌شکند).
    .replace(/[\u200B\u200D\uFEFF]/g, "") // zero-width (بدون ZWNJ)
    .replace(/\u200c/g, " ") // ZWNJ → space
    .replace(/ي/g, "ی") // ARABIC YEH -> FARSI YEH
    .replace(/ك/g, "ک") // ARABIC KAF -> KEHEH
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[ً-ْـ]/g, "") // اعراب + تطویل
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * آیا متن شامل کلیدواژه است؟
 *
 * تطبیق «شامل» است (نه تطابق کاملِ کلمه) چون متن محصول فارسی است و
 * کلیدواژه‌ها می‌توانند با پیشوند/پسوند ظاهر شوند («شوره» در «ضدشوره»).
 * برای جلوگیری از false-positive روی کلمات بسیار کوتاه، طول حداقل ۳
 * لازم است («مو» در «موند» نباید match شود).
 */
export function containsKeyword(haystack: string, keyword: string): boolean {
  const hay = normalizeForMatch(haystack)
  const needle = normalizeForMatch(keyword)

  if (!hay || !needle || needle.length < 3) {
    return false
  }

  return hay.includes(needle)
}

/**
 * استخراج همهٔ match های یک دیکشنری از متن.
 * خروجی: لیست مقادیر canonical، بدون تکرار، به ترتیب دیکشنری.
 */
export function matchDictionary(
  text: string,
  dictionary: ReadonlyArray<readonly [string, readonly string[]]>
): string[] {
  const out: string[] = []
  const seen = new Set<string>()

  for (const [canonical, keywords] of dictionary) {
    if (seen.has(canonical)) {
      continue
    }

    const matched = keywords.some((keyword) => containsKeyword(text, keyword))

    if (matched) {
      seen.add(canonical)
      out.push(canonical)
    }
  }

  return out
}

/**
 * استخراج «نوع مو» — یک مقدار (اولین match) یا null.
 *
 * چرا فقط یکی؟ چون موی یک نفر هم‌زمان «خشک و آسیب‌دیده» توصیف می‌شود
 * و برچسب canonical باید یکتا بماند. اگر هیچ کلیدواژه‌ای نبود → null.
 */
export function extractHairType(text: string): ExtractedAttribute {
  const matches = matchDictionary(text, HAIR_TYPE_DICTIONARY)
  return matches.length > 0 ? matches[0] : null
}

/**
 * استخراج «مشکلات» — لیست مقادیر (می‌تواند چندتا باشد) یا null.
 */
export function extractConcerns(text: string): string[] | null {
  const matches = matchDictionary(text, CONCERNS_DICTIONARY)
  return matches.length > 0 ? matches : null
}

/**
 * استخراج «نوع پوست» — یک مقدار یا null.
 */
export function extractSkinType(text: string): ExtractedAttribute {
  const matches = matchDictionary(text, SKIN_TYPE_DICTIONARY)
  return matches.length > 0 ? matches[0] : null
}

/** ساختار attributes نهایی. */
export interface ProductAttributes {
  hair_type: ExtractedAttribute
  concerns: string[] | null
  skin_type: ExtractedAttribute
}

/**
 * استخراج attributes از متن محصول (عنوان + زیرعنوان + متن‌های metadata).
 *
 * @param texts  فهرست متن‌هایی که باید برای کلیدواژه‌ها جست‌وجو شوند.
 */
export function extractProductAttributes(
  texts: ReadonlyArray<string | null | undefined>
): ProductAttributes {
  const corpus = texts
    .map((t) => normalizeForMatch(t))
    .filter((t) => t.length > 0)
    .join(" \u0001 ")

  return {
    hair_type: extractHairType(corpus),
    concerns: extractConcerns(corpus),
    skin_type: extractSkinType(corpus),
  }
}
