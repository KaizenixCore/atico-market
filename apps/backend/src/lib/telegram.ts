// ─── Telegram Bot API client (از طریق رله) ────────────────────────────────────
// توکن و سکرت هیچگاه هاردکد نمی‌شوند — فقط از env خوانده می‌شوند.
// ⚠️ سرور در ایران به api.telegram.org مستقیم دسترسی ندارد؛ بنابراین
// TELEGRAM_API_BASE (رله) الزامی است. اگر ست نباشد، بدون تلاش اتصال
// خطای شفاف می‌گیریم (fail-fast) — نه ۲۰ ثانیه timeout مبهم.

const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_PRODUCT_PATH_PREFIX = "/ir/products/";

export interface TelegramEnvInfo {
  hasToken: boolean;
  hasApiBase: boolean;
  hasRelaySecret: boolean;
  apiBase: string;
  usingRelay: boolean;
}

/** خواندن آدرس پایهٔ فروشگاه از env (پسوند اسلش انتهایی حذف می‌شود) */
export function getStorefrontBaseUrl(): string | null {
  const raw = (process.env.STOREFRONT_URL || "").trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

/**
 * پیشوند مسیر محصول در استورفرانت — قابل‌تنظیم؛ پیش‌فرض برابر الگوی
 * تأییدشدهٔ real storefront (بعد از تست گام ۱: /ir/products/ مستقیم 200).
 */
export function getProductPathPrefix(): string {
  const raw = (process.env.PRODUCT_PATH_PREFIX || "").trim();
  if (raw)
    return raw.startsWith("/")
      ? raw.replace(/\/+$/, "/")
      : `/${raw.replace(/\/+$/, "")}/`;
  return DEFAULT_PRODUCT_PATH_PREFIX;
}

export class TelegramApiError extends Error {
  code: string;
  constructor(message: string, code = "TG_UNKNOWN") {
    super(message);
    this.name = "TelegramApiError";
    this.code = code;
  }
}

export function getTelegramEnv(): TelegramEnvInfo {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const rawApiBase = (process.env.TELEGRAM_API_BASE || "").trim();
  const apiBase = rawApiBase ? rawApiBase.replace(/\/+$/, "") : "";
  const relaySecret = (process.env.RELAY_SECRET || "").trim();
  return {
    hasToken: token.length > 0,
    hasApiBase: apiBase.length > 0,
    hasRelaySecret: relaySecret.length > 0,
    apiBase,
    usingRelay: apiBase.length > 0,
  };
}

/** اگر env ناقص باشد پیام خطای کاربرپسند برمی‌گرداند وگرنه null (fail-fast) */
export function getTelegramConfigError(): string | null {
  const env = getTelegramEnv();
  if (!env.hasToken) return "TELEGRAM_BOT_TOKEN تنظیم نشده است";
  // رله اجباری است — بدون آن مستقیم به api.telegram.org نمی‌رویم
  if (!env.hasApiBase) return "رلهٔ تلگرام تنظیم نشده است (TELEGRAM_API_BASE)";
  if (!env.hasRelaySecret) return "RELAY_SECRET تنظیم نشده است";
  return null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * تشخیص ریشه‌ای 401:
 * HTTP 401 می‌تواند از Relay (سکرت رد شود) یا از Telegram (توکن ربات نامعتبر).
 *  - Telegram در خطاهای 401/400/403 پاسخ JSON با { ok:false, error_code, description } می‌دهد.
 *  - Worker (Cloudflare) معمولاً JSON ساده مانند { ok:false, error:"Unauthorized" }
 *    یا { ok:false, error:"Method not allowed" } برمی‌گرداند (بدون error_code/description).
 * این تابع بر اساس شکل body، منبع خطا را طبقه‌بندی می‌کند.
 * خروجی: پیام فارسی، code، و diagnostic (بدنهٔ طبقه‌بندی‌شده، redacted، max 200 chars).
 */
export function classifyTelegramError(
  status: number,
  data: any,
  rawText: string
): { message: string; code: string; diagnostic: string } {
  const bodySnippet = (rawText || "").slice(0, 200);
  const isTelegramJson =
    data && typeof data === "object" && typeof data.ok === "boolean" && !!(data.error_code || data.description);

  if (status === 401 && isTelegramJson) {
    return {
      message: "توکن ربات نامعتبر است (از BotFather توکن جدید بگیرید)",
      code: "TG_BOT_TOKEN_INVALID",
      diagnostic: `Telegram 401: ${bodySnippet}`,
    };
  }
  if ((status === 401 || status === 403) && !isTelegramJson) {
    // پاسخ Worker (خطای احراز رله) — بدنه ویژگی worker دارد
    return {
      message: "احراز هویت رله ناموفق (RELAY_SECRET یا هدر رله اشتباه است)",
      code: "TG_RELAY_AUTH",
      diagnostic: `Relay ${status}: ${bodySnippet}`,
    };
  }
  if (status === 400) {
    const d = String(data?.description || "").toLowerCase();
    if (d.includes("chat not found")) {
      return {
        message: "شناسه‌ی کانال اشتباه است یا ربات ادمین کانال نیست",
        code: "TG_CHAT_NOT_FOUND",
        diagnostic: `Telegram 400: ${bodySnippet}`,
      };
    }
    if (d.includes("bot was blocked") || d.includes("not enough rights") || d.includes("forbidden")) {
      return {
        message: "ربات در کانال ادمین نیست",
        code: "TG_FORBIDDEN",
        diagnostic: `Telegram 400: ${bodySnippet}`,
      };
    }
  }
  if (status === 404 && !isTelegramJson) {
    return {
      message: "رله مسیر را نمی‌شناسد (worker path/binding ناسازگار است)",
      code: "TG_RELAY_PATH",
      diagnostic: `Relay 404: ${bodySnippet}`,
    };
  }
  if (status === 405 && !isTelegramJson) {
    return {
      message: "رله متد را مجاز نمی‌داند (worker method mismatch)",
      code: "TG_RELAY_METHOD",
      diagnostic: `Relay 405: ${bodySnippet}`,
    };
  }
  if (status >= 500) {
    return {
      message: (data?.code === "RELAY_MISCONFIGURED" ? "رله RELAY_SECRET تنظیم نشده است (Worker)" : "خطای داخلی رله"),
      code: "TG_RELAY_5XX",
      diagnostic: `Relay ${status}: ${bodySnippet}`,
    };
  }
  return {
    message: bodySnippet || `HTTP ${status}`,
    code: `TG_HTTP_${status}`,
    diagnostic: `HTTP ${status}: ${bodySnippet}`,
  };
}

/**
 * هر متد Bot API را روی رله صدا می‌زند.
 * در صورت خطا، TelegramApiError با کد مناسب و پیام فارسی پرتاب می‌شود
 * (پیام خام برای دیباگ در detail لاگ قابل ثبت است).
 */
export async function callTelegramApi<T>(
  method: string,
  params: Record<string, unknown> | FormData = {},
  overrides?: { botToken?: string; relaySecret?: string; apiBase?: string }
): Promise<T> {
  const env = getTelegramEnv();

  // override ها (اعتبارنامهٔ DB) مقدم بر env هستند؛ اگر نباشند از env
  const botToken =
    overrides?.botToken && overrides.botToken.trim()
      ? overrides.botToken.trim()
      : (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const relaySecret =
    overrides?.relaySecret && overrides.relaySecret.trim()
      ? overrides.relaySecret.trim()
      : (process.env.RELAY_SECRET || "").trim();
  const apiBaseRaw =
    overrides?.apiBase && overrides.apiBase.trim()
      ? overrides.apiBase.replace(/\/+$/, "")
      : env.apiBase;

  const configError = (() => {
    if (!botToken) return "TELEGRAM_BOT_TOKEN تنظیم نشده است";
    if (!apiBaseRaw) return "رلهٔ تلگرام تنظیم نشده است (TELEGRAM_API_BASE)";
    if (!relaySecret) return "RELAY_SECRET تنظیم نشده است";
    return null;
  })();
  if (configError) throw new TelegramApiError(configError, "TG_NOT_CONFIGURED");

  const url = `${apiBaseRaw}/bot${botToken}/${method}`;

  // نام هدر رله قابل‌پیکربندی است (RELAY_SECRET_HEADER) — پیش‌فرض x-relay-secret
  const relayHeader = (process.env.RELAY_SECRET_HEADER || "x-relay-secret")
    .trim()
    .toLowerCase();

  const headers: Record<string, string> = {};
  if (apiBaseRaw) headers[relayHeader] = relaySecret;

  // اگر بدنه FormData است، به fetch مستقیم بده تا content-type/boundary خودش را بگذارد
  const isForm = typeof FormData !== "undefined" && params instanceof FormData;
  if (!isForm) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers,
        ...(isForm ? { body: params as unknown as FormData } : { body: JSON.stringify(params) }),
      },
      DEFAULT_TIMEOUT_MS
    );
  } catch (err: any) {
    const msg = String(err?.message || err || "network error");
    if (msg.includes("abort") || msg.includes("ABORT_ERR")) {
      throw new TelegramApiError(
        "رله پاسخ نداد (احتمال قطعی شبکه یا فیلترینگ)",
        "TG_TIMEOUT"
      );
    }
    throw new TelegramApiError(
      `خطای شبکه در ارتباط با رله: ${msg}`,
      "TG_NETWORK"
    );
  }

  const rawText = await response.text().catch(() => "");
  let data: any = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }

  if (!response.ok || !data?.ok) {
    const cls = classifyTelegramError(response.status, data, rawText);
    const err = new TelegramApiError(cls.message, cls.code);
    (err as any).rawDescription = rawText.slice(0, 300);
    (err as any).diagnostic = cls.diagnostic;
    (err as any).status = response.status;
    throw err;
  }

  return data.result as T;
}