import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { readFileSync, writeFileSync, renameSync, chmodSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { SMS_MODULE } from "../../../../modules/sms";
import { ensureEventsSeeded } from "../../../../lib/sms/events";
import { deepMergeEventMaps } from "../../../../lib/sms/settings";

/**
 * ============================================================
 * SMS Provider-aware Settings Storage
 * ============================================================
 * Base URL: https://edge.ippanel.com/v1
 *
 * SECURITY: API Key Sentinel Pattern
 * - apiKey هرگز در پاسخ GET به فرانت بازنمی‌گردد
 * - فقط hasApiKey: true/false برمی‌گردد
 * - در POST اگر apiKey "__UNCHANGED__" یا شامل * باشد، نادیده گرفته می‌شود
 * - کلید واقعی فقط در storage ذخیره می‌شود و هرگز overwrite با ماسک نمی‌شود
 * ============================================================
 */

interface SmsSettings {
  activeProvider: string;
  serviceStatus: {
    smsEnabled: boolean;
    loginSmsEnabled: boolean;
    orderSmsEnabled: boolean;
    orderStatusSmsEnabled: boolean;
    shipmentSmsEnabled: boolean;
  };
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
      };
    };
  };
  otp: {
    codeLength: number;
    validitySeconds: number;
    resendWaitSeconds: number;
    maxFailedAttempts: number;
    resendLimitEnabled: boolean;
    failedAttemptLimitEnabled: boolean;
  };
  /** G50 — رجیستری ۱۰ رویداد (منبع واحد حقیقت) */
  events?: Record<string, any>;
}

// ─── Constants ──────────────────────────────────────────────────────────────

/** آدرس درست IPPanel Edge API طبق مستندات رسمی */
const DEFAULT_BASE_URL = "https://edge.ippanel.com/v1";

/** Sentinel value for unchanged API key */
const UNCHANGED_SENTINEL = "__UNCHANGED__";

const DEFAULT_SETTINGS: SmsSettings = {
  activeProvider: "ippanel",
  serviceStatus: {
    smsEnabled: false,
    loginSmsEnabled: false,
    orderSmsEnabled: false,
    orderStatusSmsEnabled: false,
    shipmentSmsEnabled: false,
  },
  providers: {
    ippanel: {
      apiKey: "",
      senderNumber: "",
      baseUrl: DEFAULT_BASE_URL,
      patterns: {
        loginPattern: "",
        orderPattern: "",
        orderStatusPattern: "",
        shipmentPattern: "",
        otpPattern: "",
        otpCodeVariable: "code",
      },
    },
  },
  otp: {
    codeLength: 6,
    validitySeconds: 120,
    resendWaitSeconds: 60,
    maxFailedAttempts: 5,
    resendLimitEnabled: true,
    failedAttemptLimitEnabled: true,
  },
};

// ─── Storage helpers ────────────────────────────────────────────────────────

// استفاده از پوشه .local-storage به جای storage برای جلوگیری از restart watcher
// فایل‌های داخل storage باعث restart شدن dev server می‌شوند
const STORAGE_DIR = process.env.MEDUSA_STORAGE_DIR
  ? join(process.env.MEDUSA_STORAGE_DIR)
  : join(process.cwd(), ".local-storage");
const STORAGE_PATH = join(STORAGE_DIR, "sms-settings.json");

function ensureStorageDir(): void {
  if (!existsSync(STORAGE_DIR)) {
    try {
      mkdirSync(STORAGE_DIR, { recursive: true, mode: 0o700 });
    } catch {
      // if mkdir fails, write will fail gracefully
    }
  }
}

function loadSettings(): SmsSettings {
  try {
    if (existsSync(STORAGE_PATH)) {
      const data = readFileSync(STORAGE_PATH, "utf-8");
      const parsed = JSON.parse(data);
      // Migrate old format (flat ippanel) to new provider-aware format
      if (parsed.ippanel && !parsed.providers) {
        const migrated: SmsSettings = {
          activeProvider: "ippanel",
          serviceStatus: parsed.serviceStatus || DEFAULT_SETTINGS.serviceStatus,
          providers: {
            ippanel: {
              apiKey: parsed.ippanel.apiKey || "",
              senderNumber: parsed.ippanel.senderNumber || "",
              baseUrl: parsed.ippanel.baseUrl || DEFAULT_BASE_URL,
              patterns: parsed.patterns || {
                loginPattern: "",
                orderPattern: "",
                orderStatusPattern: "",
                shipmentPattern: "",
                otpPattern: "",
                otpCodeVariable: "code",
              },
            },
          },
          otp: parsed.otp || DEFAULT_SETTINGS.otp,
        };
        saveSettings(migrated);
        return migrated;
      }
      return { ...DEFAULT_SETTINGS, ...parsed, providers: { ...DEFAULT_SETTINGS.providers, ...parsed.providers } };
    }
  } catch {
    // File doesn't exist or is corrupted → return defaults
  }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(settings: SmsSettings): void {
  ensureStorageDir();
  // G50 — نوشتن atomic (temp + rename) برای جلوگیری از corrupt شدن تنظیمات
  const tmpPath = `${STORAGE_PATH}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmpPath, JSON.stringify(settings, null, 2), { encoding: "utf-8", mode: 0o600, flag: "wx" });
  chmodSync(tmpPath, 0o600);
  renameSync(tmpPath, STORAGE_PATH);
  // T5 — مجوز 600 (فقط owner)
  try {
    chmodSync(STORAGE_PATH, 0o600);
  } catch {
    /* ignore */
  }
}

/**
 * بررسی می‌کند که آیا یک apiKey واقعی است یا ماسک/سنتیل/خالی
 * true = مقدار واقعی است و باید ذخیره شود
 * false = ماسک/سنتیل/خالی است و نباید جایگزین شود
 */
function isRealApiKey(key: string | undefined | null): boolean {
  if (!key || typeof key !== "string") return false;
  const trimmed = key.trim();
  if (trimmed === "") return false;
  if (trimmed === UNCHANGED_SENTINEL) return false;
  // اگر فقط شامل * یا • (Unicode bullet) باشد، ماسک است
  if (/^[*•]+$/.test(trimmed)) return false;
  // اگر شامل * باشد هم ماسک محسوب می‌شود
  if (trimmed.includes("*")) return false;
  return true;
}

/**
 * پاکسازی تنظیمات برای پاسخ به فرانت
 * - apiKey واقعی هرگز به فرانت برنمی‌گردد
 * - به جای آن hasApiKey: true/false برمی‌گردد
 */
function sanitizeForResponse(settings: SmsSettings): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {
    activeProvider: settings.activeProvider,
    serviceStatus: settings.serviceStatus,
    otp: settings.otp,
    events: settings.events || {},
    providers: {},
  };

  for (const [providerId, providerData] of Object.entries(settings.providers)) {
    const cleaned = sanitized.providers as Record<string, unknown>;

    if (providerId === "melipayamak") {
      // S1: پسورد Write-Only — هرگز مقدار برای فرانت برنمی‌گردد؛ فقط has_password
      const mp = providerData as any;
      cleaned[providerId] = {
        username: String(mp.username || ""),
        from: String(mp.from || ""),
        has_password: isRealApiKey(mp.password),
        baseUrl: "https://rest.payamak-panel.com",
        patterns: {},
      };
      continue;
    }

    const hasRealKey = isRealApiKey(providerData.apiKey);
    cleaned[providerId] = {
      // apiKey حذف شده — به جاش hasApiKey
      hasApiKey: hasRealKey,
      senderNumber: providerData.senderNumber || "",
      baseUrl: providerData.baseUrl || DEFAULT_BASE_URL,
      patterns: providerData.patterns || {},
    };
  }

  return sanitized;
}

// ─── API Routes ─────────────────────────────────────────────────────────────

/** آمار سبک برای تب وضعیت (هرگز باعث خطای صفحه نمی‌شود) */
async function getSmsStats(scope: any): Promise<{ sentToday: number; failed24h: number } | null> {
  try {
    const service = scope?.resolve?.(SMS_MODULE);
    if (!service || typeof service.listAndCountSmsLogs !== "function") return null;

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [[, sentToday], [, failed24h]] = await Promise.all([
      service.listAndCountSmsLogs({ status: "sent", created_at: { $gte: startOfDay } }),
      service.listAndCountSmsLogs({ status: "failed", created_at: { $gte: since24h } }),
    ]);

    return { sentToday: Number(sentToday) || 0, failed24h: Number(failed24h) || 0 };
  } catch {
    return null;
  }
}

/** وضعیت env برای providerهای مبتنی بر متغیر محیطی (ملی‌پیامک) */
function getProviderEnvSummary(): Record<string, unknown> {
  const username = process.env.MELIPAYAMAK_USERNAME || "";
  const password = process.env.MELIPAYAMAK_PASSWORD || "";
  const from = process.env.MELIPAYAMAK_FROM || "";
  return {
    melipayamak: {
      configured: Boolean(username && password && from),
      hasUsername: Boolean(username),
      hasPassword: Boolean(password),
      from,
    },
  };
}

// GET /admin/custom/sms-settings
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    let settings = loadSettings();

    // G50 — seed ایدمپوتنت رجیستری ۱۰ رویداد (+ اصلاح پترن اشتباه ثبت سفارش)
    const seeded = ensureEventsSeeded(settings as any);
    if (seeded.changed) {
      saveSettings(seeded.settings as SmsSettings);
      settings = seeded.settings as SmsSettings;
    }

    const response = sanitizeForResponse(settings);
    const stats = await getSmsStats((req as any).scope);

    console.log("[SMS-GET] Response (no apiKey exposed): hasApiKey=", (response.providers as Record<string, any>)?.ippanel?.hasApiKey);
    res.json({ settings: response, stats, env: getProviderEnvSummary() });
  } catch {
    res.status(500).json({ error: "خطا در دریافت تنظیمات پیامک" });
  }
}

// POST /admin/custom/sms-settings
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const currentSettings = loadSettings();
    const updatedSettings: SmsSettings = JSON.parse(JSON.stringify(currentSettings));

    // Update activeProvider if provided
    if (typeof body.activeProvider === "string") {
      updatedSettings.activeProvider = body.activeProvider;
    }

    // Update serviceStatus if provided
    if (body.serviceStatus && typeof body.serviceStatus === "object") {
      updatedSettings.serviceStatus = {
        ...currentSettings.serviceStatus,
        ...(body.serviceStatus as Record<string, boolean>),
      };
    }

    // Update provider data if provided
    if (body.providers && typeof body.providers === "object") {
      for (const [providerId, incomingData] of Object.entries(body.providers as Record<string, any>)) {
        const currentProvider = currentSettings.providers[providerId] || {};
        const merged: any = { ...currentProvider };

        // فقط فیلدهای مشخص را ادغام کن
        if (incomingData.senderNumber !== undefined) {
          merged.senderNumber = String(incomingData.senderNumber);
        }
        if (incomingData.baseUrl !== undefined) {
          merged.baseUrl = String(incomingData.baseUrl);
        }
        if (incomingData.patterns && typeof incomingData.patterns === "object") {
          merged.patterns = {
            ...(currentProvider.patterns || {}),
            ...(incomingData.patterns as Record<string, string>),
          };
        }

        // ===== KEY SENTINEL LOGIC =====
        // apiKey را فقط اگر واقعی باشد ذخیره کن
        const incomingKey = incomingData.apiKey;
        if (isRealApiKey(incomingKey)) {
          // مقدار واقعی جدید → ذخیره کن
          merged.apiKey = String(incomingKey).trim();
        } else {
          // ماسک/سنتیل/خالی → کلید قبلی را حفظ کن
          if (currentProvider.apiKey) {
            merged.apiKey = currentProvider.apiKey;
          } else {
            merged.apiKey = "";
          }
        }

        // ===== G50-3.5: ملی‌پیامک — با قاعدهٔ S2 (خالی/ماسک = «تغییر نده») =====
        if (providerId === "melipayamak") {
          for (const field of ["username", "from"] as const) {
            const raw = (incomingData as any)[field];
            if (typeof raw === "string" && raw.trim() !== "" && !raw.includes("*")) {
              merged[field] = raw.trim();
            }
          }
          // S1 — پسورد write-only: فقط مقدار واقعی ذخیره می‌شود؛ سنتینل/ماسک/خالی → حفظ قبلی
          if (isRealApiKey((incomingData as any).password)) {
            merged.password = String((incomingData as any).password).trim();
          }
        }

        updatedSettings.providers[providerId] = merged;
      }
    }

    // Update OTP settings if provided
    if (body.otp && typeof body.otp === "object") {
      updatedSettings.otp = {
        ...currentSettings.otp,
        ...(body.otp as Record<string, unknown>),
      };
    }

    // G50 — به‌روزرسانی رجیستری رویدادها (deep merge: هر کلیدی که در body نیامده،
    // مقدار قبلی حفظ می‌شود)
    if (body.events && typeof body.events === "object") {
      (updatedSettings as any).events = deepMergeEventMaps(
        (currentSettings as any).events || {},
        body.events as Record<string, any>
      );
    }

    saveSettings(updatedSettings);

    // Log verification: read back and check apiKey integrity
    const verifySettings = loadSettings();
    const ippanelKey = verifySettings.providers.ippanel?.apiKey || "";
    console.log(`[SMS-POST] Saved. IPPanel key configured=${Boolean(ippanelKey)}`);

    res.json({
      success: true,
      message: "تنظیمات با موفقیت ذخیره شد.",
      settings: sanitizeForResponse(verifySettings) as any,
    });
  } catch (error) {
    console.error("[SMS-POST] Error:", error);
    res.status(500).json({
      success: false,
      error: "خطا در ذخیره تنظیمات پیامک. لطفاً دوباره تلاش کنید.",
    });
  }
}
