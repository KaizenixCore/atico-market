// ─── G51 — نرمال‌سازی متغیرهای پترن ───────────────────────────────────────────
// API آی‌پی‌پنل ممکن است متغیرها را به شکل رشته، آبجکت ({name,type,len}) یا هر
// شکل دیگری برگرداند. هر مقدار باید پیش از رسیدن به UI به رشته تبدیل شود،
// وگرنه رندر آبجکت در JSX باعث خطای React #31 و صفحهٔ سفید می‌شود.

/** تبدیل یک متغیر پترن به برچسب رشته‌ای (هرگز throw نمی‌کند) */
export function normalizePatternVariable(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["name", "key", "variable", "title", "code"]) {
      const candidate = obj[key];
      if (typeof candidate === "string" && candidate.trim() !== "") return candidate.trim();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return "";
}

/** تبدیل لیست متغیرهای پترن به آرایهٔ رشته‌ای تمیز */
export function normalizePatternVariables(input: unknown): string[] {
  if (input === null || input === undefined) return [];
  if (!Array.isArray(input)) {
    const single = normalizePatternVariable(input);
    return single ? [single] : [];
  }
  return input.map(normalizePatternVariable).filter((item) => item !== "");
}
