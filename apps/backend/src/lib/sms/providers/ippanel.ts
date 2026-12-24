// ─── G50 — IppanelProvider ───────────────────────────────────────────────────
// ⚠️ منطق fetch عمداً از مسیر OTP فعلی کپی شده است (D1):
//    endpoint، هدر Authorization بدون Bearer، sending_type:"pattern"،
//    from_number بدون «+»، code، recipients و params.
// مسیر OTP (`api/store/auth/otp/request`) در این تسک صفر تغییر می‌کند.

import { buildIppanelHeaders, normalizeIppanelApiKey } from "../ippanel-auth";
import type { SmsHealth, SmsProvider, SmsResult } from "../types";

const DEFAULT_BASE_URL = "https://edge.ippanel.com/v1";

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, redirect:"error", signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

export class IppanelProvider implements SmsProvider {
  readonly name = "ippanel" as const;
  private apiKey: string;
  private senderNumber: string;
  private baseUrl: string;

  constructor(cfg: { apiKey?: string | null; senderNumber?: string | null; baseUrl?: string | null }) {
    this.apiKey = normalizeIppanelApiKey(cfg.apiKey);
    this.senderNumber = String(cfg.senderNumber || "").trim();
    this.baseUrl = DEFAULT_BASE_URL;
  }

  isConfigured(): boolean {
    return !!this.apiKey && !!this.senderNumber;
  }

  /** recipients = ["09XXXXXXXXX"] — دقیقاً مثل کد فعلی OTP */
  private recipient(to: string): string {
    const d = String(to).replace(/\D+/g, "");
    if (d.startsWith("98") && d.length === 12) return "0" + d.slice(2);
    return d;
  }

  async sendPattern(to: string, patternCode: string, params: Record<string, string>): Promise<SmsResult> {
    if (!this.isConfigured()) {
      return { ok: false, errorCode: "not_configured", errorMessage: "اطلاعات IPPanel کامل نیست." };
    }
    if (!patternCode) {
      return { ok: false, errorCode: "no_pattern", errorMessage: "کد پترن تعیین نشده است." };
    }

    const sendUrl = `${this.baseUrl}/api/send`;
    // ⚠️ ساختار body عیناً مثل مسیر OTP فعلی
    const payload = {
      sending_type: "pattern",
      from_number: this.senderNumber.replace(/^\+/, ""),
      code: patternCode,
      recipients: [this.recipient(to)],
      params: { ...params },
    };

    try {
      const response = await fetchWithTimeout(
        sendUrl,
        {
          method: "POST",
          headers: buildIppanelHeaders(this.apiKey),
          body: JSON.stringify(payload),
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
        const mid =
          data?.data?.message_outbox_ids?.[0] ||
          data?.data?.message_outbox_id ||
          data?.message_outbox_id ||
          undefined;
        return {
          ok: true,
          providerMessageId: mid !== undefined && mid !== null ? String(mid) : undefined,
          httpStatus: response.status,
        };
      }

      return {
        ok: false,
        httpStatus: response.status,
        // فقط 5xx قابل retry است؛ 4xx هرگز (D2)
        retryable: response.status >= 500,
        errorCode: data?.meta?.message_code || String(response.status),
        errorMessage: data?.meta?.message || data?.message || `HTTP ${response.status}`,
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

  /** پلن فعلی IPPanel ارسال متن آزاد ندارد → not_supported (بدون throw) */
  async sendText(): Promise<SmsResult> {
    return {
      ok: false,
      errorCode: "not_supported",
      errorMessage: "IPPanel در پلن فعلی از ارسال متن آزاد پشتیبانی نمی‌کند.",
    };
  }

  async checkHealth(): Promise<SmsHealth> {
    if (!this.apiKey) return { ok: false, message: "کلید API تنظیم نشده است." };
    try {
      const response = await fetchWithTimeout(
        `${this.baseUrl}/api/payment/credit/mine`,
        { method: "GET", headers: buildIppanelHeaders(this.apiKey) },
        10000
      );
      const rawText = await response.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        /* غیر-JSON */
      }
      const meta = data?.meta || data;
      if (response.ok && meta?.status === true) {
        const credit = Number(data?.data?.credit);
        return { ok: true, credit: Number.isFinite(credit) ? credit : undefined };
      }
      return { ok: false, message: data?.meta?.message || data?.message || `HTTP ${response.status}` };
    } catch (error: any) {
      const isTimeout = error?.name === "AbortError";
      return { ok: false, message: isTimeout ? "زمان اتصال به پایان رسید." : error?.message || "خطای شبکه" };
    }
  }
}
