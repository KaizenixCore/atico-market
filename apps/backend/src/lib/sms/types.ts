// ─── G50 — انواع مشترک لایه پیامک ─────────────────────────────────────────────

export type SmsProviderName = "ippanel" | "melipayamak";

/** نتیجهٔ یک عملیات ارسال در لایه provider (هرگز throw نمی‌کند) */
export interface SmsResult {
  ok: boolean;
  providerMessageId?: string;
  errorCode?: string;
  errorMessage?: string;
  /** کد HTTP در صورت وجود — برای تصمیم‌گیری retry */
  httpStatus?: number;
  /** خطای شبکه/تایم‌اوت/5xx → قابل retry */
  retryable?: boolean;
}

export interface SmsHealth {
  ok: boolean;
  credit?: number;
  message?: string;
}

export interface SmsProvider {
  name: SmsProviderName;
  isConfigured(): boolean;
  sendPattern(to: string, patternCode: string, params: Record<string, string>): Promise<SmsResult>;
  sendText(to: string, text: string): Promise<SmsResult>;
  checkHealth(): Promise<SmsHealth>;
}

export type SmsLogStatus = "queued" | "sent" | "failed" | "skipped";

/** یک رویداد در رجیستری (منبع واحد حقیقت) */
export interface SmsEventDef {
  event_key: string;
  title_fa: string;
  ippanel_pattern_code: string;
  params: string[];
  fallback_text_template: string;
  enabled: boolean;
  sort_order: number;
}

export interface SmsDispatchInput {
  eventKey: string;
  to: string;
  orderId?: string | null;
  params?: Record<string, unknown>;
  trackingCode?: string | null;
  /** تست/دستی از پنل: oردر_id برای idempotency استفاده نمی‌شود و فلگ __test در لاگ ثبت می‌گردد */
  test?: boolean;
}

export interface SmsDispatchResult {
  status: SmsLogStatus;
  reason?: string;
  provider?: string;
  providerMessageId?: string;
  errorCode?: string;
  errorMessage?: string;
  maskedParams?: Record<string, string>;
}
