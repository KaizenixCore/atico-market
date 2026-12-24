// ─── G50 — MelipayamakProvider (پشتیبان) ─────────────────────────────────────
// فقط sendText پیاده می‌شود: کدهای پترن IPPanel روی ملی‌پیامک معتبر نیستند، پس
// fallback متن رندرشده را روی خط خدماتی می‌فرستد.
// Base URL تأییدشده: https://rest.payamak-panel.com
//   ارسال : POST /api/SendSMS/SendSMS  (form-urlencoded) → [{ RecId, Error }]
//   اعتبار: POST /api/SendSMS/GetCredit
// credentials از env: MELIPAYAMAK_USERNAME / MELIPAYAMAK_PASSWORD / MELIPAYAMAK_FROM

import type { SmsHealth, SmsProvider, SmsResult } from "../types";

const DEFAULT_BASE_URL = "https://rest.payamak-panel.com";

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

/** استخراج دفاعیِ عدد از پاسخ نامشخص (هرگز throw) */
function extractNumber(data: unknown, depth = 0): number | undefined {
  if (depth > 4) return undefined;
  if (typeof data === "number") return Number.isFinite(data) ? data : undefined;
  if (typeof data === "string") {
    const n = Number(data.trim());
    return data.trim() !== "" && Number.isFinite(n) ? n : undefined;
  }
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = extractNumber(item, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (data && typeof data === "object") {
    for (const key of ["credit", "Credit", "value", "Value", "amount", "Amount", "remaining"]) {
      if (key in (data as Record<string, unknown>)) {
        const found = extractNumber((data as Record<string, unknown>)[key], depth + 1);
        if (found !== undefined) return found;
      }
    }
  }
  return undefined;
}

/** R-F② — پارس پاسخ شیئی سرویس REST ملی‌پیامک: { Value, RetStatus, StrRetStatus } */
interface MpObjectResponse {
  handled: boolean
  ok: boolean
  value?: unknown
  errorCode?: string
  errorMessage?: string
}

function parseObjectResponse(data: unknown): MpObjectResponse {
  if (!data || typeof data !== "object" || Array.isArray(data)) return { handled: false, ok: false }
  const obj = data as Record<string, unknown>
  if (!("RetStatus" in obj)) return { handled: false, ok: false }

  const ret = Number(obj.RetStatus)
  const str = String(obj.StrRetStatus ?? "").trim()
  if (ret === 1) return { handled: true, ok: true, value: obj.Value }

  return {
    handled: true,
    ok: false,
    errorCode: `melipayamak:${Number.isFinite(ret) ? ret : "?"}:${str || "unknown"}`,
    errorMessage: `خطای ملی‌پیامک (${str || "نامشخص"})`,
  }
}

export class MelipayamakProvider implements SmsProvider {
  readonly name = "melipayamak" as const;
  private username: string;
  private password: string;
  private from: string;
  private baseUrl: string;

  constructor(cfg?: { username?: string; password?: string; from?: string; baseUrl?: string }) {
    // S3: اولویت خواندن پنل > env (خالی بودن پنل = بازگشت به env، نه پاک‌کردن)
    this.username = String(cfg?.username || process.env.MELIPAYAMAK_USERNAME || "").trim();
    this.password = String(cfg?.password || process.env.MELIPAYAMAK_PASSWORD || "").trim();
    this.from = String(cfg?.from || process.env.MELIPAYAMAK_FROM || "").trim();
    this.baseUrl = String(cfg?.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  }

  /** env ناقص → false، بدون throw و بدون crash */
  isConfigured(): boolean {
    return !!this.username && !!this.password && !!this.from;
  }

  /** to = "09XXXXXXXXX" (D5) */
  private recipient(to: string): string {
    const d = String(to).replace(/\D+/g, "");
    if (d.startsWith("98") && d.length === 12) return "0" + d.slice(2);
    return d;
  }

  /** کدهای پترن IPPanel روی ملی‌پیامک معتبر نیستند */
  async sendPattern(): Promise<SmsResult> {
    return {
      ok: false,
      errorCode: "not_supported",
      errorMessage: "ملی‌پیامک فقط برای ارسال متن (fallback) استفاده می‌شود.",
    };
  }

  async sendText(to: string, text: string): Promise<SmsResult> {
    if (!this.isConfigured()) {
      return { ok: false, errorCode: "not_configured", errorMessage: "اطلاعات ملی‌پیامک در env تنظیم نشده است." };
    }
    const body = new URLSearchParams({
      username: this.username,
      password: this.password,
      to: this.recipient(to),
      from: this.from,
      text,
      isFlash: "false",
    });

    try {
      const response = await fetchWithTimeout(
        `${this.baseUrl}/api/SendSMS/SendSMS`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        },
        10000
      );
      const rawText = await response.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        /* غیر-JSON */
      }

      if (response.ok) {
        // R-F② — شکل شیئی REST: { Value, RetStatus, StrRetStatus }
        const parsed = parseObjectResponse(data)
        if (parsed.handled) {
          if (parsed.ok) {
            return {
              ok: true,
              providerMessageId:
                parsed.value !== undefined && parsed.value !== null ? String(parsed.value) : undefined,
              httpStatus: response.status,
            }
          }
          return {
            ok: false,
            httpStatus: response.status,
            errorCode: parsed.errorCode,
            errorMessage: parsed.errorMessage,
          }
        }

        // شکل آرایه‌ای قدیمی: [{ RecId, Error }]
        if (Array.isArray(data) && data.length > 0) {
          const first = data[0] || {};
          const err = Number(first.Error);
          if (err === 0) {
            return {
              ok: true,
              providerMessageId:
                first.RecId !== undefined && first.RecId !== null ? String(first.RecId) : undefined,
              httpStatus: response.status,
            };
          }
          return {
            ok: false,
            httpStatus: response.status,
            errorCode: String(first.Error),
            errorMessage: `خطای ملی‌پیامک (کد ${first.Error})`,
          };
        }

        // سازگاری عقب‌رو: پاسخ عددی/رشته‌ای قدیمی («1» = موفق)
        const legacy =
          typeof data === "number" ? data : typeof data === "string" ? Number(data.trim()) : NaN
        if (Number.isFinite(legacy) && legacy === 1) {
          return { ok: true, httpStatus: response.status }
        }
      }

      return {
        ok: false,
        httpStatus: response.status,
        retryable: response.status >= 500,
        errorCode: String(response.status),
        errorMessage: `پاسخ غیرمنتظره از ملی‌پیامک (HTTP ${response.status})`,
      };
    } catch (error: any) {
      const isTimeout = error?.name === "AbortError";
      return {
        ok: false,
        retryable: true,
        errorCode: isTimeout ? "timeout" : "network_error",
        errorMessage: isTimeout ? "زمان ارسال به پایان رسید." : error?.message || "خطای شبکه",
      };
    }
  }

  /** اعتبار — پارس دفاعی؛ عدد استخراج نشد → ok:false با «نامشخص» (نه throw) */
  async checkHealth(): Promise<SmsHealth> {
    if (!this.username || !this.password) {
      return { ok: false, message: "نام کاربری/رمز ملی‌پیامک تنظیم نشده است." };
    }
    const body = new URLSearchParams({ username: this.username, password: this.password });
    try {
      const response = await fetchWithTimeout(
        `${this.baseUrl}/api/SendSMS/GetCredit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
        },
        10000
      );
      const rawText = await response.text();
      let data: unknown = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = rawText;
      }
      // R-F② — در شکل شیئی، RetStatus تعیین‌کننده است (خطا را «موجودی» نخوان)
      const parsed = parseObjectResponse(data)
      if (parsed.handled && !parsed.ok) {
        return { ok: false, message: parsed.errorMessage || "موجودی نامشخص" }
      }
      const credit = extractNumber(parsed.handled ? parsed.value : data)
      if (credit !== undefined) return { ok: true, credit }
      return { ok: false, message: "موجودی نامشخص" }
    } catch (error: any) {
      const isTimeout = error?.name === "AbortError";
      return { ok: false, message: isTimeout ? "زمان اتصال به پایان رسید." : "موجودی نامشخص" };
    }
  }
}
