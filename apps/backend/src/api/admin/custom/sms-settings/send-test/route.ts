import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import crypto from "crypto";

// ─── IPPanel Auth Helpers (RAW token, NO "Bearer" prefix) ───────────────────
function normalizeIppanelApiKey(value: string | undefined | null): string {
  if (!value) return "";
  return String(value).trim().replace(/^["']|["']$/g, "").replace(/[\n\r]/g, "").trim();
}
function buildIppanelHeaders(apiKey: string): Record<string, string> {
  const cleanKey = normalizeIppanelApiKey(apiKey);
  return { Authorization: cleanKey, "Content-Type": "application/json", Accept: "application/json" };
}
function safeKeyDebug(key: string) {
  const clean = normalizeIppanelApiKey(key);
  return {
    exists: !!clean, length: clean.length, prefix: clean.slice(0, 6), suffix: clean.slice(-6),
    sha256: crypto.createHash("sha256").update(clean).digest("hex"),
    hasWhitespace: /\s/.test(clean), authMode: "RAW_TOKEN_NO_PREFIX",
  };
}

interface SmsSettings {
  activeProvider: string;
  serviceStatus: { smsEnabled: boolean; loginSmsEnabled: boolean; orderSmsEnabled: boolean; orderStatusSmsEnabled: boolean; shipmentSmsEnabled: boolean };
  providers: {
    [providerId: string]: {
      apiKey?: string;
      senderNumber?: string;
      baseUrl?: string;
      patterns?: {
        loginPattern?: string;
        orderPattern?: string;
        orderStatusPattern?: string;
        shipmentPattern?: string;
        otpPattern?: string;
        otpCodeVariable?: string;
      } & Record<string, string>;
    };
  };
  otp: { codeLength: number; validitySeconds: number; resendWaitSeconds: number; maxFailedAttempts: number; resendLimitEnabled: boolean; failedAttemptLimitEnabled: boolean };
}

const DEFAULT_BASE_URL = "https://edge.ippanel.com/v1";

function getStoragePath(): string {
  const baseDir = process.env.MEDUSA_STORAGE_DIR || process.cwd();
  return join(baseDir, ".local-storage", "sms-settings.json");
}

function loadSettings(): SmsSettings | null {
  const storagePath = getStoragePath();
  try {
    if (existsSync(storagePath)) {
      const data = readFileSync(storagePath, "utf-8");
      const parsed = JSON.parse(data);
      if (parsed.ippanel && !parsed.providers) {
        return {
          activeProvider: "ippanel",
          serviceStatus: parsed.serviceStatus || { smsEnabled: false, loginSmsEnabled: false, orderSmsEnabled: false, orderStatusSmsEnabled: false, shipmentSmsEnabled: false },
          providers: {
            ippanel: {
              apiKey: parsed.ippanel.apiKey || "",
              senderNumber: parsed.ippanel.senderNumber || "",
              baseUrl: parsed.ippanel.baseUrl || DEFAULT_BASE_URL,
              patterns: parsed.patterns || {}
            }
          },
          otp: parsed.otp || { codeLength: 6, validitySeconds: 120, resendWaitSeconds: 60, maxFailedAttempts: 5, resendLimitEnabled: true, failedAttemptLimitEnabled: true }
        };
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * فقط کلید واقعی (نه ماسک/سنتیل/خالی) را برمی‌گرداند
 */
function getRealApiKey(apiKey: string | undefined | null): string | null {
  if (!apiKey || typeof apiKey !== "string") return null;
  const trimmed = apiKey.trim();
  if (trimmed === "") return null;
  if (trimmed === "__UNCHANGED__") return null;
  if (/^[*•]+$/.test(trimmed)) return null;
  if (trimmed.includes("*")) return null;
  return trimmed;
}

/**
 * Convert Iranian mobile to E.164 format:
 * 09123456789 → +989123456789
 */
function toE164(phone: string): string {
  const clean = phone.trim().replace(/[\s\-\(\)]/g, "");
  if (clean.startsWith("+")) return clean;
  if (clean.startsWith("00")) return "+" + clean.slice(2);
  if (clean.startsWith("0")) return "+98" + clean.slice(1);
  return "+" + clean;
}

function isIranianMobile(phone: string): boolean {
  const clean = phone.trim().replace(/[\s\-\(\)]/g, "");
  return /^(\+98|0|98)?9\d{9}$/.test(clean);
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number = 10000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, redirect:"error", signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

// POST /admin/custom/sms-settings/send-test
// Send a test SMS via IPPanel Edge API
// از کلید واقعی ذخیره‌شده در storage استفاده می‌کند
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = (req.body || {}) as { phone?: string; type?: string };
    const { phone, type } = body;

    // Validate phone number
    if (!phone || typeof phone !== "string" || phone.trim() === "") {
      res.status(400).json({
        success: false,
        message: "شماره موبایل معتبر وارد کنید.",
      });
      return;
    }

    const phoneClean = phone.trim().replace(/[\s\-\(\)]/g, "");
    if (!isIranianMobile(phoneClean)) {
      res.status(400).json({
        success: false,
        message: "شماره موبایل معتبر نیست. لطفاً یک شماره موبایل ۱۱ رقمی ایرانی وارد کنید.",
      });
      return;
    }

    const e164Phone = toE164(phoneClean);

    const settings = loadSettings();
    if (!settings) {
      res.status(400).json({
        success: false,
        message: "تنظیمات سرویس پیامک ذخیره نشده است. لطفاً ابتدا تنظیمات اتصال را ذخیره کنید.",
      });
      return;
    }

    const activeProvider = settings.activeProvider || "ippanel";
    const providerData = settings.providers[activeProvider];

    if (!providerData) {
      res.status(400).json({
        success: false,
        message: "تنظیمات سرویس پیامک کامل نیست. لطفاً ابتدا تنظیمات اتصال را ذخیره کنید.",
      });
      return;
    }

    // ===== KEY LOGIC: فقط از کلید واقعی ذخیره‌شده در storage استفاده کن
    const realApiKey = getRealApiKey(providerData.apiKey);
    const effectiveBaseUrl = DEFAULT_BASE_URL;
    const { senderNumber, patterns } = providerData;

    console.log(`[SMS-SEND] Using apiKey: ${realApiKey ? "YES (length=" + realApiKey.length + ")" : "NO"}`);

    if (!realApiKey || !senderNumber) {
      res.status(400).json({
        success: false,
        message: "تنظیمات اتصال کامل نیست. لطفاً کلید API و شماره فرستنده را در بخش تنظیمات اتصال وارد و ذخیره کنید.",
      });
      return;
    }

    // Build the pattern code and variables based on message type
    const p = patterns || {};
    let patternCode = "";
    let patternParams: Record<string, string> = {};
    const otpVar = p.otpCodeVariable || "code";

    switch (type) {
      case "login":
        patternCode = p.loginPattern || p.otpPattern || "";
        patternParams = { [otpVar]: Math.floor(100000 + Math.random() * 900000).toString() };
        break;
      case "order":
        patternCode = p.orderPattern || "";
        patternParams = { name: "کاربر", order_id: "TEST-001" };
        break;
      case "status":
        patternCode = p.orderStatusPattern || "";
        patternParams = { name: "کاربر", order_id: "TEST-001", status: "در حال پردازش" };
        break;
      case "shipment":
        patternCode = p.shipmentPattern || "";
        patternParams = { name: "کاربر", tracking_code: "IRTEST123456" };
        break;
      default:
        patternCode = p.otpPattern || "";
        patternParams = { [otpVar]: "123456" };
    }

    if (!patternCode) {
      res.status(400).json({
        success: false,
        message: "پترن مورد نظر تنظیم نشده است. لطفاً ابتدا پترن را در تنظیمات وارد کنید.",
      });
      return;
    }

    // Send via IPPanel Edge API
    // POST {baseUrl}/api/send
    const sendUrl = `${effectiveBaseUrl}/api/send`;
    console.log(`[SMS-SEND] Calling: POST ${sendUrl} | pattern=${patternCode} | to=${e164Phone}`);

    try {
      const cleanApiKey = normalizeIppanelApiKey(realApiKey);
      console.log("[SMS-SEND] cleanApiKey debug:", JSON.stringify(safeKeyDebug(cleanApiKey)));

      const response = await fetchWithTimeout(
        sendUrl,
        {
          method: "POST",
          headers: buildIppanelHeaders(cleanApiKey),
          body: JSON.stringify({
            sending_type: "pattern",
            from_number: senderNumber,
            code: patternCode,
            recipients: [e164Phone],
            params: patternParams,
          }),
        },
        10000
      );

      if (response.ok) {
        const text = await response.text();
        let data: any = {};
        try { data = JSON.parse(text); } catch {}
        console.log(`[SMS-SEND] Success:`, JSON.stringify(data).slice(0, 200));
        const messageOutboxId = data?.data?.message_outbox_id || data?.message_outbox_id;
        const status = data?.status;
        if (status === true || status === "true" || response.ok) {
          const msg = messageOutboxId
            ? `پیامک تست با موفقیت ارسال شد (شناسه: ${messageOutboxId})`
            : "پیامک تست با موفقیت ارسال شد.";
          res.json({ success: true, message: msg, messageId: messageOutboxId });
        } else {
          res.status(400).json({
            success: false,
            message: "ارسال پیامک با مشکل مواجه شد. پاسخ غیرمنتظره از IPPanel.",
          });
        }
      } else {
        const text = await response.text().catch(() => "");
        let data: any = {};
        try { data = JSON.parse(text); } catch {}
        const errorCode = data?.message_code || data?.code || "";
        const errorMsg = data?.message || data?.error || "";
        console.log(`[SMS-SEND] HTTP ${response.status}: code=${errorCode} msg=${errorMsg}`);

        let errorMessage = "ارسال پیامک با مشکل مواجه شد.";
        if (errorCode === "400-1") errorMessage = "اطلاعات ارسالی صحیح نیست. لطفاً پترن و پارامترها را بررسی کنید.";
        else if (errorCode === "400-2") errorMessage = "پترن مورد نظر یافت نشد یا غیرفعال است.";
        else if (errorCode === "400-3") errorMessage = "شماره فرستنده نامعتبر است.";
        else if (errorCode === "401" || errorCode === "401-1") errorMessage = "کلید API نامعتبر یا منقضی شده است.";
        else if (errorCode === "403") errorMessage = "دسترسی غیرمجاز به سرویس پیامک.";
        else if (errorMsg) errorMessage = errorMsg;

        res.status(400).json({
          success: false,
          message: errorMessage,
        });
      }
    } catch (fetchErr: any) {
      const errMsg = fetchErr?.message || "";
      console.log(`[SMS-SEND] Fetch error: ${errMsg}`);

      if (errMsg.includes("abort") || errMsg.includes("timeout") || errMsg.includes("Abort")) {
        res.status(400).json({
          success: false,
          message: "زمان ارسال پیامک به پایان رسید (۱۰ ثانیه). لطفاً اتصال اینترنت خود را بررسی کنید.",
        });
      } else if (errMsg.includes("ENOTFOUND") || errMsg.includes("ECONNREFUSED") || errMsg.includes("ENETUNREACH") || errMsg.includes("FETCH_ERROR")) {
        res.status(400).json({
          success: false,
          message: "اتصال به سرور IPPanel برقرار نشد (خطای شبکه). لطفاً اتصال اینترنت خود را بررسی کنید.",
        });
      } else if (errMsg.includes("TypeError")) {
        res.status(400).json({
          success: false,
          message: "خطای شبکه در ارتباط با IPPanel. لطفاً اتصال اینترنت و آدرس Base URL را بررسی کنید.",
        });
      } else {
        res.status(400).json({
          success: false,
          message: "خطا در برقراری اتصال به IPPanel. لطفاً اتصال اینترنت خود را بررسی کنید.",
        });
      }
    }
  } catch (error) {
    console.error("[SMS-SEND] Unexpected error:", error);
    res.status(500).json({
      success: false,
      message: "خطای داخلی سرور هنگام ارسال پیامک تست.",
    });
  }
}