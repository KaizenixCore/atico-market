// ──────────────────────────────────────────────────────────────────────────
// Pure, deterministic resolver for the storefront product spec sheet.
// Constraints: no I/O, no Date, no Math.random, no env, no mutation of input.
// Must be byte-identical on the Next.js server and the browser (no locale APIs).
// ──────────────────────────────────────────────────────────────────────────

export type SpecAttributeDTO = {
  id: string
  name: string
  type: "select" | "multiselect" | "number" | "text" | "boolean"
  unit: string | null
  sort_order: number
  numeric_value: number | null
  custom_value: string | null
  labels: string[]
}

export type SpecGroupDTO = {
  id: string
  name: string
  sort_order: number
  attributes: SpecAttributeDTO[]
}

export type SpecDisplayRow = { key: string; label: string; value: string }

export type SpecDisplayGroup = {
  key: string
  title: string
  rows: SpecDisplayRow[]
}

// ── internal helpers ──────────────────────────────────────────────────────

const FA_DIGITS: Record<string, string> = {
  "0": "۰",
  "1": "۱",
  "2": "۲",
  "3": "۳",
  "4": "۴",
  "5": "۵",
  "6": "۶",
  "7": "۷",
  "8": "۸",
  "9": "۹",
}

/** 0-9 → ۰-۹ (no locale API → server/client identical). */
function toPersianDigits(str: string): string {
  return str.replace(/[0-9]/g, (d) => FA_DIGITS[d] ?? d)
}

function isMeaningful(v: string | null | undefined): boolean {
  return v != null && v.trim().length > 0
}

/**
 * Format a number to a Persian string with a manual thousands separator (٬).
 * Integers → no decimals; decimals → trailing zeros trimmed.
 * NaN / Infinity / non-finite → null (caller treats it as "no value").
 */
export function digits(value: number): string | null {
  if (typeof value !== "number" || Number.isNaN(value) || !Number.isFinite(value)) {
    return null
  }
  const negative = value < 0
  const abs = Math.abs(value)

  let body: string
  if (Number.isInteger(abs)) {
    body = String(abs)
  } else {
    body = String(Number(abs.toFixed(6)))
      .replace(/\.?0+$/, "")
      .replace(/\.$/, "")
  }

  const dot = body.indexOf(".")
  const intPart = dot === -1 ? body : body.slice(0, dot)
  const decPart = dot === -1 ? "" : body.slice(dot)
  const intWithSep = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, "٬")

  return toPersianDigits((negative ? "-" : "") + intWithSep + decPart)
}

// ── public API ────────────────────────────────────────────────────────────

/**
 * Resolve one attribute to a display row. Returns null when there is nothing
 * meaningful to show (the row is then omitted).
 */
export function resolveSpecDisplay(attr: SpecAttributeDTO): SpecDisplayRow | null {
  if (!attr) return null
  const key = attr.id
  const label = isMeaningful(attr.name) ? attr.name.trim() : key

  // 1) select / multiselect → join labels with Persian comma
  if (Array.isArray(attr.labels) && attr.labels.length > 0) {
    const joined = attr.labels.filter(isMeaningful).join("، ")
    if (joined.length > 0) return { key, label, value: joined }
  }

  const numeric = attr.numeric_value

  // 2) number with unit → "۲۲ کیلوگرم" (from numeric_value, never custom_value)
  if (numeric != null && isMeaningful(attr.unit)) {
    const d = digits(numeric)
    if (d !== null) return { key, label, value: `${d} ${attr.unit!.trim()}` }
  }

  // 3) number, no unit, but custom_value is meaningful → the unit lives inside
  //    the text (dirty data like custom_value="۲۲ کیلوگرم")
  if (numeric != null && !isMeaningful(attr.unit) && isMeaningful(attr.custom_value)) {
    return { key, label, value: attr.custom_value!.trim() }
  }

  // 4) number, no unit, nothing else → just the digits
  if (numeric != null) {
    const d = digits(numeric)
    if (d !== null) return { key, label, value: d }
  }

  // 5) text / boolean → custom_value
  if (isMeaningful(attr.custom_value)) {
    return { key, label, value: attr.custom_value!.trim() }
  }

  // 6) nothing → hide
  return null
}

// stable tie-breaker: sort_order asc → name (fa) → id
function byStableOrder(
  a: { sort_order: number; name: string; id: string },
  b: { sort_order: number; name: string; id: string }
): number {
  return (
    a.sort_order - b.sort_order ||
    a.name.localeCompare(b.name, "fa") ||
    a.id.localeCompare(b.id)
  )
}

/**
 * Build display groups: resolve each attribute, drop null rows, drop groups
 * left empty, stable-sort by (sort_order, name-fa, id). Never mutates input.
 */
export function toDisplayGroups(groups: SpecGroupDTO[] | undefined): SpecDisplayGroup[] {
  if (!Array.isArray(groups)) return []

  const out: SpecDisplayGroup[] = []
  const groupCopy = [...groups]
  groupCopy.sort(byStableOrder)

  for (const g of groupCopy) {
    if (!g || !Array.isArray(g.attributes)) continue

    const attrCopy = [...g.attributes]
    attrCopy.sort(byStableOrder)

    const rows: SpecDisplayRow[] = []
    for (const a of attrCopy) {
      const row = resolveSpecDisplay(a)
      if (row) rows.push(row)
    }
    if (rows.length === 0) continue

    out.push({
      key: g.id,
      title: isMeaningful(g.name) ? g.name.trim() : "مشخصات کلی",
      rows,
    })
  }

  return out
}