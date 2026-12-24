// ─── G50 — ذخیره/خواندن تنظیمات پیامک (JSON + atomic write) ───────────────────
// تنظیمات عمداً در DB نیست: `.local-storage/sms-settings.json` منبع حقیقت است.

import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "fs";
import { join } from "path";

export interface SmsSettingsRaw {
  activeProvider?: string;
  serviceStatus?: Record<string, boolean>;
  providers?: Record<string, any>;
  otp?: Record<string, any>;
  events?: Record<string, any>;
  [key: string]: any;
}

export function getSmsStorageDir(): string {
  return process.env.MEDUSA_STORAGE_DIR
    ? join(process.env.MEDUSA_STORAGE_DIR)
    : join(process.cwd(), ".local-storage");
}

/** اولین کاندیدای خروجی را برمی‌گرداند (برای merge های تو‌در‌تو — V2) */
export function deepMergeEventMaps(
  current: Record<string, any>,
  incoming: Record<string, any>
): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(current || {})) out[key] = value;
  for (const [key, value] of Object.entries(incoming || {})) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const prev = out[key];
      out[key] = deepMergeEventMaps(prev && typeof prev === "object" && !Array.isArray(prev) ? prev : {}, value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

export function getSmsSettingsPath(): string {
  return join(getSmsStorageDir(), "sms-settings.json");
}

/** خواندن تنظیمات با سازگاری عقب‌رو (شکل قدیمی ippanel تو‌در‌تو) */
export function loadSmsSettings(): SmsSettingsRaw | null {
  const path = getSmsSettingsPath();
  try {
    if (!existsSync(path)) return null;
    const parsed = JSON.parse(readFileSync(path, "utf-8"));
    if (parsed && parsed.ippanel && !parsed.providers) {
      return {
        activeProvider: "ippanel",
        serviceStatus: parsed.serviceStatus,
        providers: {
          ippanel: {
            apiKey: parsed.ippanel.apiKey || "",
            senderNumber: parsed.ippanel.senderNumber || "",
            baseUrl: parsed.ippanel.baseUrl || "",
            patterns: parsed.patterns || {},
          },
        },
        otp: parsed.otp,
        events: parsed.events,
      };
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * نوشتن atomic: ابتدا فایل temp، سپس rename (جلوگیری از corrupt شدن).
 * هرگز مستقیم روی فایل اصلی نمی‌نویسیم.
 */
export function saveSmsSettingsAtomic(data: SmsSettingsRaw): void {
  const dir = getSmsStorageDir();
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  const target = getSmsSettingsPath();
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
  renameSync(tmp, target);
  // T5 — مجوز 600: فقط owner
  try {
    chmodSync(target, 0o600);
  } catch {
    /* برخی فایل‌سیستم‌ها chmod را رد می‌کنند — مجوز پیش‌فرض کافی است */
  }
}
