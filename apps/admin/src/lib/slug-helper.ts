// ─── تبدیل نام فارسی به نامک (slug) انگلیسی ────────────────────────────────
//
// رفتار:
//   1) متن نرمالسازی میشود (شکل استاندارد حروف عربی/فارسی، ارقام فارسی → لاتین،
//      حذف اعراب، یکسانسازی فاصلهها)
//   2) ابتدا بلندترین عبارت از دیکشنری عبارات چک میشود (طولانیترین اول، تا
//      عبارت «حداکثر دور خشککن» قبل از «دور خشککن» شکار شود)
//   3) اگر در دیکشنری نبود، حروف فارسی به لاتین تبدیل و به kebab-case میچسبند

/** نرمالسازی متن فارسی قبل از تبدیل به slug */
export function normalizeFa(value: string): string {
  return value
    // حروف عربی → معادل فارسی
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/أ|إ|آ/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ی')
    // حذف اعراب و علامتهای تشدید
    .replace(/[\u064B-\u0652]/g, '')
    // ارقام فارسی و عربی → لاتین
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    // حذف نیمفاصله و فاصلهی مجازی (هر دو املای «خشککن» یکی شود)
    .replace(/[\u200C\u200F]/g, '')
    // فاصلهها ← فضای واحد
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * نسخهی «چسبیده» برای جستجوی عبارتی: جدا از نرمالسازی، فاصلهها را هم حذف میکند
 * تا املای «دور خشککن» (با فاصله) هم با «دور خشککن» (بدون فاصله) مطابقت کند.
 */
function squashed(text: string): string {
  return text.replace(/[\s\u200C\u200F]/g, '')
}

/**
 * دیکشنری عبارتهای شناختهشده.
 * قبل از ترجمهی حروف، کل عبارت (نرمالشده) پیدا میشود و مستقیم slug میگیرد.
 * جستجو بر اساس طول نزولی انجام میشود تا بلندترین عبارت اول چک شود.
 */
const PHRASE_DICT: Record<string, string> = {
  'حداکثر دور خشککن': 'spin-speed',
  'دور خشککن': 'spin-speed',
  'جنس درام': 'drum-material',
  'کشور برند': 'brand-country',
}

/** جستجوی عبارت در دیکشنری — طولانیترین عبارت اول */
export function findPhraseSlug(normalized: string): string | null {
  const keys = Object.keys(PHRASE_DICT).sort((a, b) => b.length - a.length)
  for (const key of keys) {
    const normKey = normalizeFa(key)
    // تطبیق دقیق بعد از نرمالسازی، یا تطبیقِ «چسبیده» (بیفاصله) برای املای متفاوت
    if (normKey === normalized || squashed(normKey) === squashed(normalized)) {
      return PHRASE_DICT[key]
    }
  }
  return null
}

/** نگاشت حروف فارسی → لاتین (برای slugهای ساده و انگلیسی) */
const FA_TO_LATIN: Record<string, string> = {
  ا: 'a',
  ب: 'b',
  پ: 'p',
  ت: 't',
  ث: 's',
  ج: 'j',
  چ: 'ch',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'z',
  ر: 'r',
  ز: 'z',
  ژ: 'zh',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'z',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'gh',
  ک: 'k',
  گ: 'g',
  ل: 'l',
  م: 'm',
  ن: 'n',
  و: 'v',
  ه: 'h',
  ی: 'y',
}

/** تبدیل fallback: حروف فارسی → لاتین، حروف لاتین حفظ میشوند */
function transliterate(value: string): string {
  let out = ''
  for (const ch of value) {
    // حرف لاتین/عدد از قبل → نگه دار
    if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase()
      continue
    }
    out += FA_TO_LATIN[ch] || ''
  }
  return out
}

/**
 * تولید نامک (slug) از روی نام فارسی.
 *
 * @example
 *   generateSlug('حداکثر دور خشککن')   // → 'spin-speed'
 *   generateSlug('دور خشککن')          // → 'spin-speed'
 *   generateSlug('جنس درام')           // → 'drum-material'
 *   generateSlug('کشور برند')          // → 'brand-country'
 *   generateSlug('ظرفیت شستوشو')       // → 'zarfiyat-shestovshu'
 *   generateSlug('مشخصات عمومی')       // → 'moshakhasat-omoomi'
 */
export function generateSlug(input: string): string {
  const normalized = normalizeFa(input)
  if (!normalized) return ''

  const phrase = findPhraseSlug(normalized)
  if (phrase) return phrase

  return (
    transliterate(normalized)
      // هر غیرحروف/غیرعددی (فاصله، خط تیره، نقطه، ...) ← خط تیره
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  )
}