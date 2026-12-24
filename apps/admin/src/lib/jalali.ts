/**
 * Jalali (Persian/Shamsi) date utilities for the admin panel.
 *
 * Uses Intl.DateTimeFormat with `fa-IR-u-ca-persian` calendar extension
 * and `timeZone: 'Asia/Tehran'` for correct day boundaries.
 *
 * IMPORTANT: Every Jalali display call MUST pin timeZone to 'Asia/Tehran'
 * to prevent React hydration mismatch between UTC server and +03:30 browser.
 */

const TEHRAN_TZ = "Asia/Tehran"

/** Convert Persian digits (۰-۹) to Latin digits (0-9) */
function persianToLatin(s: string): string {
  return s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
}

/**
 * Format a Date or ISO string to a Jalali display string.
 * Example short: "۱۴۰۵/۰۵/۱۷"
 * Example long:  "۱۷ مرداد ۱۴۰۵"
 */
export function toJalaliDisplay(
  date: Date | string,
  format: "long" | "short" = "short"
): string {
  const d = typeof date === "string" ? new Date(date) : date
  if (isNaN(d.getTime())) return "—"

  if (format === "long") {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: TEHRAN_TZ,
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(d)
  }

  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: TEHRAN_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d)
}

/**
 * Format a Date or ISO string to a Jalali countdown string.
 * Example: "تا ۱۷ مرداد ۱۴۰۵"
 */
export function toJalaliCountdown(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date
  if (isNaN(d.getTime())) return ""
  return `تا ${toJalaliDisplay(d, "long")}`
}

/**
 * Parse a Jalali date string (e.g. "۱۴۰۵/۰۵/۱۷") into components.
 * Handles Persian digits and various separators.
 */
function parseJalaliParts(jalaliStr: string): { year: number; month: number; day: number } | null {
  const latin = persianToLatin(jalaliStr)
  const parts = latin.split(/[/\s,\-]/).filter(Boolean)
  if (parts.length < 3) return null
  const year = Number(parts[0])
  const month = Number(parts[1])
  const day = Number(parts[2])
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null
  return { year, month, day }
}

/**
 * Convert Jalali date components (year, month, day) to a Gregorian Date
 * at the start of the day in Tehran timezone (00:00:00.000 +03:30).
 *
 * Uses Intl.DateTimeFormat reverse-lookup: formats a guess date to Jalali,
 * then walks forward until the Jalali components match.
 */
export function jalaliToDate(
  jYear: number,
  jMonth: number,
  jDay: number
): Date {
  // Approximate: Jalali year 1400 ≈ Gregorian 2021-03-21
  const approxGregYear = jYear - 1400 + 2021
  // Start from March 21 of the approximate year (Nowruz)
  let guess = new Date(Date.UTC(approxGregYear, 2, 21))

  // Walk forward up to 400 days to find exact match
  for (let i = 0; i < 400; i++) {
    const jalaliStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: TEHRAN_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(guess)

    const parsed = parseJalaliParts(jalaliStr)
    if (parsed && parsed.year === jYear && parsed.month === jMonth && parsed.day === jDay) {
      return guess
    }
    guess = new Date(guess.getTime() + 86400000)
  }

  // Fallback: approximate
  return new Date(Date.UTC(approxGregYear, jMonth - 1, jDay))
}

/**
 * Convert Jalali date components to start-of-day ISO string
 * (00:00:00.000 Asia/Tehran → UTC ISO).
 * Used for price_list.starts_at.
 */
export function jalaliToStartIso(
  jYear: number,
  jMonth: number,
  jDay: number
): string {
  const d = jalaliToDate(jYear, jMonth, jDay)
  const isoDate = d.toISOString().split("T")[0]
  return new Date(isoDate + "T00:00:00.000+03:30").toISOString()
}

/**
 * Convert Jalali date components to end-of-day ISO string
 * (23:59:59.999 Asia/Tehran → UTC ISO).
 * Used for price_list.ends_at.
 */
export function jalaliToEndIso(
  jYear: number,
  jMonth: number,
  jDay: number
): string {
  const d = jalaliToDate(jYear, jMonth, jDay)
  const isoDate = d.toISOString().split("T")[0]
  return new Date(isoDate + "T23:59:59.999+03:30").toISOString()
}

/**
 * Get today's Jalali date components.
 */
export function getTodayJalali(): { year: number; month: number; day: number } {
  const now = new Date()
  const jalaliStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: TEHRAN_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)

  const parsed = parseJalaliParts(jalaliStr)
  return parsed ?? { year: 0, month: 0, day: 0 }
}