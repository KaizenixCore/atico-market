import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import crypto from "crypto";
import { normalizePatternVariables } from "../../../../../lib/sms/pattern-vars";

// ─── IPPanel Auth Helpers (RAW token, NO "Bearer" prefix) ───────────────────
function normalizeIppanelApiKey(value: string | undefined | null): string {
  if (!value) return "";
  return String(value).trim().replace(/^["']|["']$/g, "").replace(/[\n\r]/g, "").trim();
}
function buildIppanelHeaders(apiKey: string): Record<string, string> {
  const cleanKey = normalizeIppanelApiKey(apiKey);
  return { Authorization: cleanKey, "Content-Type": "application/json", Accept: "application/json" };
}

interface SmsSettings {
  activeProvider: string;
  providers: {
    [providerId: string]: {
      apiKey?: string;
      baseUrl?: string;
      [key: string]: any;
    };
  };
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
          providers: { ippanel: { apiKey: parsed.ippanel.apiKey || "", baseUrl: parsed.ippanel.baseUrl || DEFAULT_BASE_URL } },
        };
      }
      return parsed;
    }
  } catch { /* ignore */ }
  return null;
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number = 10000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...options, redirect:"error", signal: controller.signal }); }
  finally { clearTimeout(timeoutId); }
}

// GET /admin/custom/sms-settings/patterns
// Fetch patterns from IPPanel
export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const settings = loadSettings();
    if (!settings) {
      res.status(400).json({ success: false, message: "تنظیمات سرویس پیامک ذخیره نشده است." });
      return;
    }

    const activeProvider = settings.activeProvider || "ippanel";
    const providerData = settings.providers[activeProvider];
    if (!providerData) {
      res.status(400).json({ success: false, message: "اطلاعات سرویس پیامک یافت نشد." });
      return;
    }

    const rawKey = providerData.apiKey || "";
    const cleanKey = normalizeIppanelApiKey(rawKey);
    if (!cleanKey) {
      res.status(400).json({ success: false, message: "کلید API ذخیره نشده است." });
      return;
    }

    const effectiveBaseUrl = DEFAULT_BASE_URL;
    const patternsUrl = `${effectiveBaseUrl}/api/patterns?page=1&per_page=100`;

    console.log(`[SMS-PATTERNS] Calling: GET ${patternsUrl}`);
    console.log(`[SMS-PATTERNS] Authorization mode: RAW_TOKEN_NO_PREFIX`);

    const response = await fetchWithTimeout(patternsUrl, {
      method: "GET",
      headers: buildIppanelHeaders(cleanKey),
    }, 10000);

    const rawText = await response.text();
    console.log(`[SMS-PATTERNS] IPPanel raw status: ${response.status}`);
    console.log(`[SMS-PATTERNS] IPPanel raw body: ${rawText.slice(0, 500)}`);

    let data: any = null;
    try { data = JSON.parse(rawText); } catch {}

    const meta = data?.meta || {};
    const metaStatus = meta?.status;

    if (response.ok && metaStatus === true) {
      // IPPanel returns pattern list in data.patterns or data
      const rawPatterns = data?.data?.patterns || data?.data || [];
      const patternList = Array.isArray(rawPatterns) ? rawPatterns : Array.isArray(data?.patterns) ? data.patterns : [];

      const patterns = patternList
        .filter((p: any) => p.pattern_status_id === 1 || p.pattern_status_id === "1")
        .map((p: any) => ({
          code: p.pattern_code || "",
          message: p.pattern_message || "",
          status: "active",
          statusFa: "فعال",
          // G51 — متغیرها همیشه به رشته تبدیل می‌شوند (آبجکت {name,type,len} → "name")
          variables: normalizePatternVariables(p.variable),
        }));

      console.log(`[SMS-PATTERNS] Success: ${patterns.length} active patterns found`);
      res.json({ success: true, patterns });
    } else {
      const messageCode = meta?.message_code || "";
      const messageText = meta?.message || data?.message || "";
      console.log(`[SMS-PATTERNS] Failed: code=${messageCode}, msg=${messageText}`);

      if (response.status === 401 || response.status === 403) {
        res.status(400).json({ success: false, message: "کلید API نامعتبر یا منقضی شده است. لطفاً کلید جدیدی از پنل IPPanel بسازید." });
      } else {
        res.status(400).json({ success: false, message: `خطا در دریافت پترن‌ها: ${messageText || `کد ${response.status}`}.` });
      }
    }
  } catch (error: any) {
    const errMsg = error?.message || "";
    console.error("[SMS-PATTERNS] Error:", errMsg);
    if (errMsg.includes("abort") || errMsg.includes("timeout")) {
      res.status(400).json({ success: false, message: "زمان دریافت پترن‌ها به پایان رسید." });
    } else if (errMsg.includes("ENOTFOUND") || errMsg.includes("ECONNREFUSED")) {
      res.status(400).json({ success: false, message: "اتصال به IPPanel برقرار نشد (خطای شبکه)." });
    } else {
      res.status(500).json({ success: false, message: "خطای داخلی سرور هنگام دریافت پترن‌ها." });
    }
  }
}