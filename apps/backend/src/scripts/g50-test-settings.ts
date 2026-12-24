// ─── G50 (R-G) — ابزار تنظیمات مخصوص اسکریپتهای تست ──────────────────────────
// قاعدهٔ سخت:
//  • فقط فیلدهای صریحاً اعلام‌شده تغییر می‌کنند (مسیرهای dot-path).
//  • بازگردانی فیلد-محدود + CAS: تنها اگر مقدار فعلی روی دیسک همان مقدارِ
//    نوشته‌شدهٔ ما باشد برمی‌گردد؛ اگر کاربر در این فاصله مقدار جدیدی ذخیره
//    کرده باشد، دست‌نخورده می‌ماند.
//  • ⛔ هیچ‌گاه روی کرِدها نوشته نمی‌شود (گارد PROTECTED_PATHS).
//  • نوشتن فقط atomic (tmp + rename + chmod 600) از طریق settings.ts.
// ⛔ نوشتن کل آبجکت اسنپ‌شات روی فایل ممنوع است.

import { loadSmsSettings, saveSmsSettingsAtomic } from "../lib/sms/settings"

export const PROTECTED_PATHS = [
  "providers.ippanel.apiKey",
  "providers.ippanel.senderNumber",
  "providers.melipayamak.username",
  "providers.melipayamak.password",
  "providers.melipayamak.from",
]

export interface FieldEdit {
  path: string
  before: any
  after: any
}

export function readPath(obj: any, path: string): any {
  return path
    .split(".")
    .reduce((acc, key) => (acc === null || acc === undefined ? undefined : acc[key]), obj)
}

function writePath(obj: any, path: string, value: any): void {
  const keys = path.split(".")
  let cur = obj
  for (const key of keys.slice(0, -1)) {
    if (cur[key] === null || cur[key] === undefined || typeof cur[key] !== "object") cur[key] = {}
    cur = cur[key]
  }
  cur[keys[keys.length - 1]] = value
}

const sameValue = (a: any, b: any) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** تغییر فیلد-محدود: مقادیر فعلی ثبت و مقادیر جدید atomic نوشته می‌شوند */
export function applyEdits(specs: Array<{ path: string; value: any }>): FieldEdit[] {
  for (const spec of specs) {
    if (PROTECTED_PATHS.includes(spec.path)) {
      throw new Error(`[G50-RG] نوشتن روی مسیر محافظت‌شده ممنوع است: ${spec.path}`)
    }
  }
  const file = loadSmsSettings()
  if (!file) throw new Error("[G50-RG] تنظیمات خوانده نشد")

  const edits: FieldEdit[] = []
  for (const spec of specs) {
    edits.push({ path: spec.path, before: readPath(file, spec.path), after: spec.value })
    writePath(file, spec.path, spec.value)
  }
  saveSmsSettingsAtomic(file)
  return edits
}

/**
 * بازگردانی فیلد-محدود با CAS.
 * فقط مسیرهایی که مقدار فعلی‌شان همان مقدارِ نوشته‌شدهٔ ماست برمی‌گردند.
 * خروجی: لیست مسیرهای واقعاً بازگردانده‌شده (برای گزارش).
 */
export function revertEdits(edits: FieldEdit[]): string[] {
  if (!edits.length) return []
  const file = loadSmsSettings()
  if (!file) return ["settings_unreadable"]

  const reverted: string[] = []
  for (const edit of edits) {
    if (PROTECTED_PATHS.includes(edit.path)) continue
    if (!sameValue(readPath(file, edit.path), edit.after)) continue // کاربر تغییر داده → دست نزن
    writePath(file, edit.path, edit.before)
    reverted.push(edit.path)
  }
  if (reverted.length) saveSmsSettingsAtomic(file)
  return reverted
}
