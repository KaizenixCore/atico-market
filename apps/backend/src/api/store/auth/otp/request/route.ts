import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { readFileSync, existsSync, writeFileSync, mkdirSync, renameSync, chmodSync } from "fs";
import { join } from "path";
import { consumeOtpIpLimit, createOtpCode, hashOtpCode } from "../../../../../lib/sms/otp-security";

interface SmsSettings {
  activeProvider: string;
  serviceStatus: { smsEnabled: boolean; loginSmsEnabled: boolean; };
  providers: {
    [providerId: string]: {
      apiKey?: string;
      senderNumber?: string;
      baseUrl?: string;
      patterns?: { loginPattern?: string; otpPattern?: string; otpCodeVariable?: string; };
    };
  };
  otp: { codeLength: number; validitySeconds: number; resendWaitSeconds: number; maxFailedAttempts: number; resendLimitEnabled: boolean; failedAttemptLimitEnabled: boolean; };
}

interface OtpRecord { phone: string; codeHash: string; attempts: number; expiresAt: number; lastResendAt?: number; }
interface OtpStorage { [phoneKey: string]: OtpRecord; }

const DEFAULT_BASE_URL = "https://edge.ippanel.com/v1";
const OTP_STORAGE_DIR = process.env.MEDUSA_STORAGE_DIR ? join(process.env.MEDUSA_STORAGE_DIR) : join(process.cwd(), ".local-storage");

function ensureDir(dir: string): void { if (!existsSync(dir)) { try { mkdirSync(dir, { recursive: true }); } catch {} } }
function getSettingsPath(): string { return join(OTP_STORAGE_DIR, "sms-settings.json"); }
function getOtpStoragePath(): string { return join(OTP_STORAGE_DIR, "otp-storage.json"); }

function loadSettings(): SmsSettings | null {
  try { if (existsSync(getSettingsPath())) return JSON.parse(readFileSync(getSettingsPath(), "utf-8")); } catch {}
  return null;
}
function loadOtpStorage(): OtpStorage { try { if (existsSync(getOtpStoragePath())) return JSON.parse(readFileSync(getOtpStoragePath(), "utf-8")); } catch {} return {}; }
function saveOtpStorage(storage: OtpStorage): void {
  ensureDir(OTP_STORAGE_DIR);
  const file = getOtpStoragePath();
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, JSON.stringify(storage), { encoding: "utf-8", mode: 0o600, flag: "wx" });
  renameSync(temp, file);
  chmodSync(file, 0o600);
}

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
function normalizePhoneForStorage(phone: string): string { return toE164(phone); }
/**
 * G53-S5 — ماسک شماره موبایل در لاگ‌ها (مثل 0901***1239).
 * فقط برای خروجی لاگ؛ منطق فلوی OTP را تغییر نمی‌دهد.
 */
function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "null";
  const digits = phone.replace(/\D/g, "");
  if (digits.length >= 8) {
    const head = digits.substring(0, 4);
    const tail = digits.substring(digits.length - 4);
    return `${head}***${tail}`;
  }
  return phone.length > 4 ? phone.substring(0, 4) + "***" : "****";
}
function isRealApiKey(key: string | undefined | null): boolean {
  if (!key || typeof key !== "string") return false;
  const trimmed = key.trim();
  if (trimmed === "") return false;
  if (trimmed === "__UNCHANGED__") return false;
  if (/^[*•]+$/.test(trimmed)) return false;
  if (trimmed.includes("*")) return false;
  return true;
}
function normalizeIppanelApiKey(value: string | undefined | null): string {
  if (!value) return "";
  return String(value).trim().replace(/^["']|["']$/g, "").replace(/[\n\r]/g, "").trim();
}
function buildIppanelHeaders(apiKey: string): Record<string, string> {
  return { Authorization: normalizeIppanelApiKey(apiKey), "Content-Type": "application/json", Accept: "application/json" };
}

/**
 * Fetch with AbortController timeout — 8 seconds max.
 * NO retry logic. One attempt only. If it fails, error is returned to user.
 */
async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number = 8000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, redirect:"error", signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Atomic lock per phone number using a Map with 120-second hard lock.
 * Once a successful OTP send completes, no further requests accepted for same phone for 120s.
 * Prevents duplicate/multiple SMS sends for same number.
 */
const phoneLocks: Map<string, number> = new Map();
const MAX_TRACKED_PHONES = 10_000

function isPhoneLocked(phoneKey: string): boolean {
  const lockedUntil = phoneLocks.get(phoneKey);
  if (!lockedUntil) return false;
  if (Date.now() < lockedUntil) return true;
  phoneLocks.delete(phoneKey);
  return false;
}

function lockPhone(phoneKey: string, durationMs: number = 120000): void {
  if (!phoneLocks.has(phoneKey) && phoneLocks.size >= MAX_TRACKED_PHONES) {
    for (const [key, until] of phoneLocks) {
      if (until <= Date.now()) phoneLocks.delete(key)
      if (phoneLocks.size < MAX_TRACKED_PHONES) break
    }
    if (phoneLocks.size >= MAX_TRACKED_PHONES) phoneLocks.delete(phoneLocks.keys().next().value as string)
  }
  phoneLocks.set(phoneKey, Date.now() + durationMs);
}

/**
 * Rate limiting — max requests per time window
 */
const requestTimestamps: Map<string, number[]> = new Map();
function cleanOldTimestamps(phoneKey: string, windowMs: number): void {
  const now = Date.now();
  const ts = requestTimestamps.get(phoneKey) || [];
  const recent = ts.filter(t => now - t < windowMs)
  if (recent.length) requestTimestamps.set(phoneKey, recent)
  else requestTimestamps.delete(phoneKey)
}
function isRateLimited(phoneKey: string, maxRequests: number, windowMs: number): boolean {
  cleanOldTimestamps(phoneKey, windowMs);
  return (requestTimestamps.get(phoneKey) || []).length >= maxRequests;
}
function addRequestTimestamp(phoneKey: string): void {
  if (!requestTimestamps.has(phoneKey) && requestTimestamps.size >= MAX_TRACKED_PHONES) {
    requestTimestamps.delete(requestTimestamps.keys().next().value as string)
  }
  const ts = requestTimestamps.get(phoneKey) || [];
  ts.push(Date.now());
  requestTimestamps.set(phoneKey, ts);
}

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const startTime = Date.now();
  console.log("[OTP-SEND-START] timestamp:", new Date().toISOString());

  try {
    const ipRetryMs = consumeOtpIpLimit(req, "otp-send", 20, 5 * 60 * 1000);
    if (ipRetryMs > 0) {
      res.setHeader("Retry-After", String(Math.ceil(ipRetryMs / 1000)));
      res.status(429).json({ success: false, message: "تعداد درخواست‌ها بیش از حد مجاز است." });
      return;
    }
    const otpSecret = process.env.JWT_SECRET;
    if (!otpSecret || otpSecret.length < 32) {
      res.status(503).json({ success: false, message: "تنظیم امن ورود در سرور کامل نیست." });
      return;
    }
    const body = (req.body || {}) as { phone?: string };
    const { phone } = body;

    if (!phone || typeof phone !== "string" || phone.trim() === "") {
      console.log("[OTP-SEND-FAIL] reason: empty phone");
      res.status(400).json({ success: false, message: "لطفاً شماره موبایل خود را وارد کنید." });
      return;
    }

    const phoneClean = phone.trim().replace(/[\s\-\(\)]/g, "");
    if (!isIranianMobile(phoneClean)) {
      console.log("[OTP-SEND-FAIL] reason: invalid phone format | input:", maskPhone(phoneClean));
      res.status(400).json({ success: false, message: "شماره موبایل معتبر نیست. لطفاً یک شماره ۱۱ رقمی وارد کنید." });
      return;
    }

    const e164Phone = toE164(phoneClean);
    const phoneKey = normalizePhoneForStorage(e164Phone);
    console.log("[OTP-SEND-INFO] phone:", maskPhone(phoneKey), "| attempt: 1");

    // ── Check atomic phone lock (120s hard lock after successful send) ──
    if (isPhoneLocked(phoneKey)) {
      const remainingMs = (phoneLocks.get(phoneKey) || 0) - Date.now();
      console.log("[OTP-SEND-BLOCKED] 429 atomic lock active | phone:", maskPhone(phoneKey), "| remainingMs:", remainingMs);
      res.status(429).json({
        success: false,
        message: "لطفاً ۲ دقیقه صبر کنید.",
        retryAfterMs: Math.max(0, remainingMs),
      });
      return;
    }

    const settings = loadSettings();
    if (!settings) {
      console.log("[OTP-SEND-FAIL] reason: no SMS settings configured");
      res.status(500).json({ success: false, message: "تنظیمات سرویس پیامک پیکربندی نشده است." });
      return;
    }
    if (!settings.serviceStatus.smsEnabled || !settings.serviceStatus.loginSmsEnabled) {
      console.log("[OTP-SEND-FAIL] reason: SMS service disabled");
      res.status(503).json({ success: false, message: "سرویس پیامک ورود فعال نیست." });
      return;
    }

    const activeProvider = settings.activeProvider || "ippanel";
    const providerData = settings.providers[activeProvider];
    if (!providerData) {
      console.log("[OTP-SEND-FAIL] reason: no provider data for", activeProvider);
      res.status(500).json({ success: false, message: "تنظیمات سرویس پیامک کامل نیست." });
      return;
    }

    const realApiKey = isRealApiKey(providerData.apiKey) ? providerData.apiKey! : null;
    if (!realApiKey || !providerData.senderNumber) {
      console.log("[OTP-SEND-FAIL] reason: missing API key or sender number");
      res.status(500).json({ success: false, message: "تنظیمات اتصال سرویس پیامک کامل نیست." });
      return;
    }

    const p = providerData.patterns || {};
    const patternCode = p.loginPattern || p.otpPattern || "";
    if (!patternCode) {
      console.log("[OTP-SEND-FAIL] reason: no OTP pattern defined");
      res.status(500).json({ success: false, message: "پترن ورود در تنظیمات پیامک تعریف نشده است." });
      return;
    }

    const otpVar = p.otpCodeVariable || "code";
    const otpSettings = settings.otp || { codeLength: 6, validitySeconds: 120, resendWaitSeconds: 60, maxFailedAttempts: 5, resendLimitEnabled: true, failedAttemptLimitEnabled: true };
    const codeLength = Math.max(6, Math.min(8, Math.floor(Number(otpSettings.codeLength) || 6)));
    const validitySeconds = Math.max(60, Math.min(600, Math.floor(Number(otpSettings.validitySeconds) || 120)));
    const resendWaitSeconds = Math.max(30, Math.min(600, Math.floor(Number(otpSettings.resendWaitSeconds) || 60)));

    const isDev = process.env.NODE_ENV === "development";
    const rateLimitMax = isDev ? 20 : 10;
    const rateLimitWindow = isDev ? 60 * 1000 : 5 * 60 * 1000;

    // ── Rate limiting ──
    if (isRateLimited(phoneKey, rateLimitMax, rateLimitWindow)) {
      const cleanTs = requestTimestamps.get(phoneKey) || [];
      const now = Date.now();
      const oldest = cleanTs.length > 0 ? cleanTs[0] : now;
      console.log("[OTP-SEND-BLOCKED] 429 rate limited | phone:", maskPhone(phoneKey));
      res.status(429).json({
        success: false,
        message: "تعداد درخواست‌های شما بیش از حد مجاز است.",
        retryAfterMs: Math.max(0, oldest + rateLimitWindow - now),
      });
      return;
    }

    // ── Check OTP storage resend limit ──
    const otpStorage = loadOtpStorage();
    const existingRecord = otpStorage[phoneKey];
    if (existingRecord && otpSettings.resendLimitEnabled) {
      const elapsed = Date.now() - (existingRecord.lastResendAt || 0);
      if (elapsed < resendWaitSeconds * 1000) {
        const remaining = Math.ceil((resendWaitSeconds * 1000 - elapsed) / 1000);
        console.log("[OTP-SEND-BLOCKED] 429 resend wait | phone:", maskPhone(phoneKey), "| remaining:", remaining, "s");
        res.status(429).json({
          success: false,
          message: `لطفاً ${remaining} ثانیه صبر کنید.`,
          retryAfterMs: resendWaitSeconds * 1000 - elapsed,
        });
        return;
      }
    }

    // ── Generate OTP code ──
    const code = createOtpCode(codeLength);
    const codeHash = hashOtpCode(code, otpSecret);
    const expiresAt = Date.now() + validitySeconds * 1000;
    console.log("[OTP-SEND-CODE] phone:", maskPhone(phoneKey), "| code: ****** | expiresAt:", new Date(expiresAt).toISOString());

    otpStorage[phoneKey] = { phone: phoneKey, codeHash, attempts: 0, expiresAt, lastResendAt: Date.now() };
    saveOtpStorage(otpStorage);
    lockPhone(phoneKey, 30000);

    // ── Send via IPPanel (single attempt, NO retry) ──
    const cleanApiKey = normalizeIppanelApiKey(realApiKey);
    const effectiveBaseUrl = DEFAULT_BASE_URL;
    const sendUrl = `${effectiveBaseUrl}/api/send`;

    const cleanSender = providerData.senderNumber.replace(/^\+/, "");
    const cleanRecipient = e164Phone.replace(/^\+98/, "0");

    const ippanelPayload = {
      sending_type: "pattern",
      from_number: cleanSender,
      code: patternCode,
      recipients: [cleanRecipient],
      params: { [otpVar]: code },
    };

    let smsId: string | null = null;
    let sendSuccess = false;
    let panelErrorCode: string | null = null; // کد خطای پنل برای لاگ [OTP-SEND-FAIL]

    try {
      // Single attempt with 8s timeout — NO retry
      const response = await fetchWithTimeout(sendUrl, {
        method: "POST",
        headers: buildIppanelHeaders(cleanApiKey),
        body: JSON.stringify(ippanelPayload),
      }, 8000);

      const elapsed = Date.now() - startTime;
      console.log("[OTP-SEND-STATUS] HTTP", response.status, "| elapsed:", elapsed, "ms");

      const rawText = await response.text();
      if (response.ok) {
        try {
          const data = JSON.parse(rawText);
          smsId = data?.data?.message_outbox_ids?.[0] || data?.data?.message_outbox_id || data?.message_outbox_id || null;
          console.log("[OTP-SEND-SUCCESS] outbox_id:", smsId, "| elapsed:", elapsed, "ms");
        } catch {
          console.log("[OTP-SEND-SUCCESS] (no outbox id) | elapsed:", elapsed, "ms");
        }
        sendSuccess = true;
      } else {
        try {
          const errData = JSON.parse(rawText);
          panelErrorCode = String(errData?.code ?? errData?.data?.code ?? errData?.status ?? response.status);
        } catch {
          panelErrorCode = String(response.status);
        }
        console.log("[OTP-SEND-FAIL] IPPanel error | HTTP:", response.status, "| code:", panelErrorCode);
      }
    } catch (fetchErr: any) {
      const elapsed = Date.now() - startTime;
      if (fetchErr.name === "AbortError") {
        panelErrorCode = "timeout";
        console.log("[OTP-SEND-FAIL] timeout after", elapsed, "ms (AbortController 8s)");
      } else {
        panelErrorCode = String(fetchErr?.message || "network").slice(0, 60);
        console.log("[OTP-SEND-FAIL] error:", fetchErr?.message || "unknown", "| elapsed:", elapsed, "ms");
      }
    }

    addRequestTimestamp(phoneKey);

    const totalElapsed = Date.now() - startTime;

    // ── Send failed: invalidate stored OTP + HTTP 502 ──
    if (!sendSuccess) {
      const liveStorage = loadOtpStorage();
      if (liveStorage[phoneKey]) delete liveStorage[phoneKey];
      saveOtpStorage(liveStorage);
      console.log(`[OTP-SEND-FAIL] phone=**** code=${panelErrorCode || "unknown"} | stored OTP invalidated`);
      // Keep the 30s failure lock to prevent hammering (existing behaviour)
      lockPhone(phoneKey, 30000);
      console.log("[OTP-SEND-LOCK] phone locked for 30s (send failed) | phone:", maskPhone(phoneKey));
      console.log("[OTP-SEND-END] total elapsed:", totalElapsed > 1000 ? (totalElapsed / 1000).toFixed(2) + "s" : totalElapsed + "ms");
      res.status(502).json({
        success: false,
        message: "ارسال کد با خطا مواجه شد، لطفاً دوباره تلاش کنید",
      });
      return;
    }

    // ── Success path (unchanged contract) ──
    lockPhone(phoneKey, 120000);
    console.log("[OTP-SEND-LOCK] phone locked for 120s | phone:", maskPhone(phoneKey));
    console.log("[OTP-SEND-END] total elapsed:", totalElapsed > 1000 ? (totalElapsed / 1000).toFixed(2) + "s" : totalElapsed + "ms");

    res.json({
      success: true,
      message: "کد تایید به شماره شما ارسال شد.",
      expiresIn: validitySeconds,
      resendAfter: resendWaitSeconds,
      outboxId: smsId,
    });
  } catch (error) {
    const totalElapsed = Date.now() - startTime;
    console.error("[OTP-SEND-FAIL] Unexpected error after", totalElapsed, "ms:", error);
    res.status(500).json({ success: false, message: "خطای داخلی سرور." });
  }
}
