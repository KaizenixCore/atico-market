// ─── G50 — لایهٔ ارسال: idempotency → provider chain → log ────────────────────
// قواعد سخت:
//  • Non-blocking مطلق: هرگز throw نمی‌کند و هرگز عملیات تجاری را fail نمی‌کند.
//  • Idempotency: INSERT-first (بدون SELECT قبلی) و گرفتن خطای 23505 (R1).
//  • اگر لاگ fail شد، ارسال ادامه می‌یابد (R3).
//  • retry فقط برای شبکه/timeout/5xx با تأخیر ۳ ثانیه (D2).

import { SMS_MODULE } from "../../modules/sms";
import { ensureEventsSeeded } from "./events";
import {
  buildEventParams,
  isDuplicateKeyError,
  maskParams,
  normalizeIranianMobile,
  renderTemplate,
} from "./normalize";
import { getProvider } from "./registry";
import { loadSmsSettings, saveSmsSettingsAtomic, type SmsSettingsRaw } from "./settings";
import type { SmsDispatchInput, SmsDispatchResult, SmsEventDef, SmsProviderName } from "./types";

const RETRY_DELAY_MS = 3000;

/** نگاشت رویداد → سوئیچ دسته‌ای موجود در serviceStatus */
const CATEGORY_TOGGLE: Record<string, string> = {
  otp_login: "loginSmsEnabled",
  customer_welcome: "orderSmsEnabled",
  order_placed: "orderSmsEnabled",
  order_shipped: "shipmentSmsEnabled",
  order_confirmed: "orderStatusSmsEnabled",
  order_packing: "orderStatusSmsEnabled",
  order_customizing: "orderStatusSmsEnabled",
  order_delivered: "orderStatusSmsEnabled",
  order_returned: "orderStatusSmsEnabled",
  order_cancelled: "orderStatusSmsEnabled",
  review_request: "orderStatusSmsEnabled",
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface ChainOutcome {
  status: "sent" | "failed";
  provider?: string;
  providerMessageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

function getSmsModuleService(container: any): any | null {
  try {
    if (!container || typeof container.resolve !== "function") return null;
    return container.resolve(SMS_MODULE) as any;
  } catch {
    return null;
  }
}

async function runProviderChain(
  settings: SmsSettingsRaw,
  eventDef: SmsEventDef,
  phone: string,
  params: Record<string, string>
): Promise<ChainOutcome> {
  const order: SmsProviderName[] =
    settings.activeProvider === "melipayamak" ? ["melipayamak", "ippanel"] : ["ippanel", "melipayamak"];

  let lastProvider: string | undefined;
  // R-C — علت همهٔ providerهای زنجیره نگه داشته می‌شود (ستون‌ها متنی‌اند، اسکیما تغییر نمی‌کند)
  const errorCodes: string[] = [];
  const errorMessages: string[] = [];

  const recordFailure = (name: string, code?: string, message?: string) => {
    // اگر خود provider نامش را در code آورده باشد (مثل melipayamak:9:InvalidNumber)
    // دوباره prefix نمی‌زنیم تا error_code تکراری نشود.
    const labeled = code && code.startsWith(`${name}:`) ? code : `${name}:${code || "unknown"}`;
    errorCodes.push(labeled);
    if (message) errorMessages.push(`${name}: ${message}`);
  };

  for (const name of order) {
    const provider = getProvider(name, settings);
    lastProvider = name;

    if (!provider.isConfigured()) {
      recordFailure(name, "not_configured", "تنظیم نشده است.");
      continue;
    }

    if (name === "ippanel") {
      let res = await provider.sendPattern(phone, eventDef.ippanel_pattern_code, params);
      // یک retry فقط برای خطای شبکه/timeout/5xx
      if (!res.ok && res.retryable) {
        await sleep(RETRY_DELAY_MS);
        res = await provider.sendPattern(phone, eventDef.ippanel_pattern_code, params);
      }
      if (res.ok) {
        return { status: "sent", provider: "ippanel", providerMessageId: res.providerMessageId };
      }
      recordFailure("ippanel", res.errorCode, res.errorMessage);
      continue; // 4xx → بدون retry، اما زنجیرهٔ fallback ادامه می‌یابد
    }

    // fallback: متن رندرشده روی خط خدماتی
    const text = renderTemplate(eventDef.fallback_text_template, params);
    const res = await provider.sendText(phone, text);
    if (res.ok) {
      return { status: "sent", provider: "melipayamak", providerMessageId: res.providerMessageId };
    }
    recordFailure("melipayamak", res.errorCode, res.errorMessage);
  }

  return {
    status: "failed",
    provider: lastProvider,
    // R-C — علت همهٔ providerهای زنجیره (مثل: ippanel:400-2|melipayamak:not_configured)
    errorCode: errorCodes.length ? errorCodes.join("|") : "send_failed",
    errorMessage: errorMessages.length ? errorMessages.join(" | ") : "ارسال پیامک ناموفق بود.",
  };
}

/**
 * ارسال یک رویداد پیامک.
 * هرگز throw نمی‌کند؛ همیشه یک نتیجهٔ ساختاریافته برمی‌گرداند.
 */
export async function dispatchSmsEvent(
  input: SmsDispatchInput,
  container: any
): Promise<SmsDispatchResult> {
  try {
    const loaded = loadSmsSettings();
    if (!loaded) return { status: "skipped", reason: "no_settings" };

    // seed ایدمپوتنت رجیستری + اصلاح پترن اشتباه (D7)
    const seeded = ensureEventsSeeded(loaded);
    const settings = seeded.settings;
    if (seeded.changed) {
      try {
        saveSmsSettingsAtomic(settings);
      } catch {
        /* تنظیمات فقط‌خواندنی → ادامه بده */
      }
    }

    const eventDef: SmsEventDef | undefined = settings.events?.[input.eventKey];
    if (!eventDef) return { status: "skipped", reason: "unknown_event" };
    if (settings.serviceStatus?.smsEnabled !== true) return { status: "skipped", reason: "sms_disabled" };
    if (eventDef.enabled !== true) return { status: "skipped", reason: "event_disabled" };

    const categoryKey = CATEGORY_TOGGLE[input.eventKey];
    if (categoryKey && settings.serviceStatus?.[categoryKey] === false) {
      return { status: "skipped", reason: "category_disabled" };
    }

    const phone = normalizeIranianMobile(input.to);
    if (!phone) return { status: "skipped", reason: "invalid_number" };

    const rawParams: Record<string, unknown> = { ...(input.params || {}) };
    if (input.trackingCode !== null && input.trackingCode !== undefined) {
      rawParams.tracking_code = input.trackingCode;
    }
    if (!rawParams.order_id && input.orderId) rawParams.order_id = input.orderId;

    const built = buildEventParams(eventDef, rawParams);
    if (built.error) return { status: "skipped", reason: built.error };
    const params = built.params;
    // V1: تست‌ها فلگ __test در لاگ دارند؛ کد OTP و token همیشه ماسک می‌شوند (R2)
    const masked = input.test ? { ...maskParams(params), __test: "true" } : maskParams(params);
    const orderId = input.orderId ? String(input.orderId) : null;

    // ── idempotency: INSERT-first رزرو (R1) — بدون SELECT قبلی ──
    const svc = getSmsModuleService(container);
    let logId: string | null = null;
    if (svc) {
      try {
        const created = await svc.createSmsLogs({
          event_key: input.eventKey,
          to: phone,
          provider: null,
          pattern_code: eventDef.ippanel_pattern_code || null,
          params: masked,
          status: "queued",
          order_id: orderId,
        });
        const record = Array.isArray(created) ? created[0] : created;
        logId = record?.id || null;
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          // ── B3: ردیف موجود را بخوان → sent: duplicate | failed/queued: reuse ──
          let existing: any = null;
          if (orderId) {
            try {
              const rows = await svc.listSmsLogs(
                { event_key: input.eventKey, order_id: orderId },
                { take: 1, order: { created_at: "ASC" } }
              );
              existing = Array.isArray(rows) ? rows[0] : rows;
            } catch {
              existing = null;
            }
          }

          if (existing?.status === "sent") {
            // duplicate = نتیجهٔ موفق و مطلوب، نه خطا
            return { status: "skipped", reason: "duplicate", maskedParams: masked };
          }

          if (existing?.id) {
            // ردیف در queued/failed گیر کرده → همان ردیف را دوباره رزرو کن (رفع بن‌بست)
            try {
              await svc.updateSmsLogs({
                selector: { id: existing.id },
                data: { status: "queued", provider: null, error_code: null, error_message: null },
              });
              logId = existing.id;
            } catch {
              logId = null;
            }
          }

          if (!logId) {
            // B2 — بدون ردیف لاگ تضمینی، ارسال انجام نمی‌شود (fail-closed)
            console.warn("[G50] رزرو مجدد ردیف لاگ ممکن نشد — ارسال لغو شد");
            return { status: "failed", reason: "log_write_failed", maskedParams: masked };
          }
        } else {
          // B2 — fail-closed: بدون ردیف لاگ، ضمانت idempotency وجود ندارد → ارسال نکن
          console.warn("[G50] نوشتن sms_log ناموفق بود — ارسال لغو شد:", (error as any)?.message || error);
          return { status: "failed", reason: "log_write_failed", maskedParams: masked };
        }
      }
    }

    // ── زنجیرهٔ provider ──
    const outcome = await runProviderChain(settings, eventDef, phone, params);

    // ── لاگ نهایی (best-effort، هرگز مانع نیست) ──
    if (svc) {
      const finalData = {
        provider: outcome.provider || null,
        status: outcome.status,
        provider_message_id: outcome.providerMessageId || null,
        error_code: outcome.errorCode || null,
        error_message: outcome.errorMessage || null,
        pattern_code: eventDef.ippanel_pattern_code || null,
      };
      try {
        if (logId) {
          await svc.updateSmsLogs({ selector: { id: logId }, data: finalData });
        } else {
          await svc.createSmsLogs({
            event_key: input.eventKey,
            to: phone,
            params: masked,
            order_id: orderId,
            ...finalData,
          });
        }
      } catch {
        /* لاگ fail شد → ارسال قبلاً انجام شده است */
      }
    }

    return {
      status: outcome.status,
      provider: outcome.provider,
      providerMessageId: outcome.providerMessageId,
      errorCode: outcome.errorCode,
      errorMessage: outcome.errorMessage,
      maskedParams: masked,
    };
  } catch (error: any) {
    // Non-blocking مطلق
    return {
      status: "failed",
      reason: "unexpected_error",
      errorMessage: error?.message || "خطای غیرمنتظره در لایهٔ پیامک",
    };
  }
}
