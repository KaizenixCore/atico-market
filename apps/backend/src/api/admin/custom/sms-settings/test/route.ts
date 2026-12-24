import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import crypto from "crypto";

// ─── IPPanel Auth Helpers (inlined to avoid deep import issues) ──────────────
// IPPanel Edge API expects RAW API key in Authorization header (NO "Bearer" prefix)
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
      patterns?: Record<string, string>;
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

// POST /admin/custom/sms-settings/test
// Test connection to IPPanel Edge API
// IMPORTANT: IPPanel expects RAW API key in Authorization header (no "Bearer" prefix)
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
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
        message: `تنظیمات سرویس ${activeProvider} یافت نشد.`,
      });
      return;
    }

    const { senderNumber } = providerData;
    const effectiveBaseUrl = DEFAULT_BASE_URL;

    // ===== KEY LOGIC: RAW token, NO "Bearer" prefix =====
    const storedApiKey = providerData.apiKey || "";
    const cleanApiKey = normalizeIppanelApiKey(storedApiKey);

    console.log("[SMS-TEST] cleanApiKey debug:", JSON.stringify(safeKeyDebug(cleanApiKey)));

    if (!cleanApiKey) {
      res.status(400).json({
        success: false,
        message: "کلید API ذخیره نشده است. لطفاً ابتدا کلید API را در بخش اتصال وارد و ذخیره کنید.",
      });
      return;
    }

    if (!senderNumber || senderNumber.trim() === "") {
      res.status(400).json({
        success: false,
        message: "شماره فرستنده وارد نشده است. لطفاً شماره فرستنده را وارد کنید.",
      });
      return;
    }

    // ===== Test connection: RAW token Authorization =====
    const testUrl = `${effectiveBaseUrl}/api/payment/credit/mine`;
    console.log(`[SMS-TEST] Calling: GET ${testUrl}`);
    console.log(`[SMS-TEST] Authorization mode: RAW_TOKEN_NO_PREFIX`);

    try {
      const response = await fetchWithTimeout(
        testUrl,
        {
          method: "GET",
          headers: buildIppanelHeaders(cleanApiKey), // ← RAW token, no "Bearer"
        },
        10000
      );

      const rawText = await response.text();
      console.log(`[SMS-TEST] IPPanel raw status: ${response.status}`);
      console.log(`[SMS-TEST] IPPanel raw body: ${rawText.slice(0, 500)}`);

      // Parse JSON response
      let data: any = null;
      try { data = JSON.parse(rawText); } catch {}
      const meta = data?.meta || data;
      const metaStatus = meta?.status;

      if (response.ok && metaStatus === true) {
        // Success!
        const credit = data?.data?.credit ?? undefined;
        console.log(`[SMS-TEST] SUCCESS! credit=${credit}`);
        if (credit !== undefined && credit !== null) {
          res.json({
            success: true,
            message: `اتصال با موفقیت برقرار شد. اعتبار حساب: ${Number(credit).toLocaleString()} ریال`,
            credit: Number(credit),
          });
        } else {
          res.json({
            success: true,
            message: "اتصال با موفقیت برقرار شد. کلید API معتبر است.",
          });
        }
      } else {
        // Failed
        const messageCode = meta?.message_code || "";
        const messageText = meta?.message || data?.message || "";
        console.log(`[SMS-TEST] Failed: code=${messageCode}, msg=${messageText}`);

        if (response.status === 401 || response.status === 403) {
          if (messageCode === "400-1" || messageText.includes("400-1") || messageText.includes("اطلاعات")) {
            res.status(400).json({
              success: false,
              message: "اطلاعات احراز هویت صحیح نیست. لطفاً کلید API و شماره فرستنده را بررسی کنید.",
              code: messageCode,
              detail: messageText,
            });
          } else {
            res.status(400).json({
              success: false,
              message: "کلید API نامعتبر یا منقضی شده است. لطفاً کلید جدیدی از پنل IPPanel بسازید.",
              code: messageCode,
              detail: messageText,
            });
          }
        } else {
          res.status(400).json({
            success: false,
            message: `خطا در اتصال به IPPanel: ${messageText || `کد ${response.status}`}.`,
            code: messageCode,
            detail: messageText,
          });
        }
      }
    } catch (fetchErr: any) {
      const errMsg = fetchErr?.message || "";
      console.log(`[SMS-TEST] Fetch error: ${errMsg}`);

      if (errMsg.includes("abort") || errMsg.includes("timeout") || errMsg.includes("Abort")) {
        res.status(400).json({
          success: false,
          message: "زمان اتصال به IPPanel به پایان رسید (۱۰ ثانیه).",
        });
      } else if (errMsg.includes("ENOTFOUND") || errMsg.includes("ECONNREFUSED") || errMsg.includes("ENETUNREACH")) {
        res.status(400).json({
          success: false,
          message: "اتصال به سرور IPPanel برقرار نشد (خطای شبکه).",
        });
      } else {
        res.status(400).json({
          success: false,
          message: "خطا در برقراری اتصال به IPPanel.",
        });
      }
    }
  } catch (error) {
    console.error("[SMS-TEST] Unexpected error:", error);
    res.status(500).json({
      success: false,
      message: "خطای داخلی سرور هنگام تست اتصال.",
    });
  }
}