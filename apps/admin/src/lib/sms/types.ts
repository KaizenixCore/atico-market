// ─── SMS Provider Types ─────────────────────────────────────────────────────

/**
 * تعریف فیلد اختصاصی یک provider
 */
export interface SmsProviderField {
  /** نام کلید در data provider */
  name: string;
  /** برچسب نمایشی فارسی */
  label: string;
  /** نوع فیلد */
  type: 'text' | 'password' | 'number' | 'select';
  /** placeholder */
  placeholder?: string;
  /** جهت متن (ltr برای API Key, شماره و...) */
  dir?: 'ltr' | 'rtl' | 'auto';
  /** مقدار پیش‌فرض */
  defaultValue?: string;
  /** آیا فیلد اجباری است */
  required?: boolean;
  /** توضیح کمکی زیر فیلد */
  hint?: string;
  /** برای select: گزینه‌ها */
  options?: { value: string; label: string }[];
}

/**
 * اینترفیس مشترک همه ارائه‌دهندگان پیامک
 */
export interface SmsProvider {
  /** شناسه یکتای provider */
  id: string;
  /** نام نمایشی فارسی */
  name: string;
  /** توضیح کوتاه */
  description?: string;
  /** آیکن (نام lucide) */
  icon?: string;
  /** فیلدهای اتصال اختصاصی این provider */
  fields: SmsProviderField[];
  /** Base URL پیش‌فرض */
  defaultBaseUrl: string;
  /** آیا از پترن پشتیبانی می‌کند */
  supportsPattern: boolean;
  /** آیا از OTP پشتیبانی می‌کند */
  supportsOtp: boolean;
  /** آیا از تست پشتیبانی می‌کند */
  supportsTest: boolean;
  /** آیا امکان دریافت پترن‌ها از provider وجود دارد */
  supportsFetchPatterns: boolean;
}

/**
 * اطلاعات ذخیره‌شده یک provider خاص
 * می‌تواند شامل فیلدهای ساده و هم اشیاء تو در تو (مثل patterns) باشد
 */
export interface SmsProviderData {
  [key: string]: string | number | boolean | undefined | Record<string, string | undefined>;
}

/**
 * ساختار کامل تنظیمات پیامک
 */
export interface SmsSettings {
  /** provider فعال فعلی */
  activeProvider: string;
  /** وضعیت سرویس (مشترک بین همه providerها) */
  serviceStatus: {
    smsEnabled: boolean;
    loginSmsEnabled: boolean;
    orderSmsEnabled: boolean;
    orderStatusSmsEnabled: boolean;
    shipmentSmsEnabled: boolean;
  };
  /** داده‌های اختصاصی هر provider */
  providers: {
    [providerId: string]: SmsProviderData;
  };
  /** تنظیمات OTP (مشترک) */
  otp: {
    codeLength: number;
    validitySeconds: number;
    resendWaitSeconds: number;
    maxFailedAttempts: number;
    resendLimitEnabled: boolean;
    failedAttemptLimitEnabled: boolean;
  };
  /** G50 — رجیستری ۱۰ رویداد پیامک */
  events?: Record<string, SmsEventDef>;
}

/**
 * پاسخ GET تنظیمات از backend
 * apiKey هرگز به فرانت برنمی‌گردد.
 */
export interface SmsSettingsResponse {
  settings: SmsSettings & {
    providers: {
      [providerId: string]: {
        /** نام شاخص key property — به جای ارسال apiKey واقعی، فقط وجود/عدم را نشان می‌دهیم */
        hasApiKey?: boolean;
        senderNumber?: string;
        baseUrl?: string;
        patterns?: Record<string, string | undefined>;
      };
    };
  };
}

export interface SaveResult {
  success: boolean;
  message: string;
  settings: SmsSettings;
}

export interface ConnectionTestResult {
  success: boolean;
  message: string;
  credit?: number;
}

export interface SendTestResult {
  success: boolean;
  message: string;
  messageId?: string;
}

export interface PatternInfo {
  pattern_code: string;
  pattern_name: string;
  pattern_status_id: number;
}

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  message: string;
  type: ToastType;
  id: number;
}

// ─── G50 — رجیستری رویدادها، لاگ و تست ──────────────────────────────────────

/** یک رویداد پیامک (منبع واحد حقیقت در backend) */
export interface SmsEventDef {
  event_key: string;
  title_fa: string;
  ippanel_pattern_code: string;
  params: string[];
  fallback_text_template: string;
  enabled: boolean;
  sort_order: number;
}

export type SmsLogStatus = 'queued' | 'sent' | 'failed' | 'skipped';

/** یک ردیف sms_log برای تب «لاگ و تست» */
export interface SmsLogItem {
  id: string;
  event_key: string;
  to: string;
  provider: string | null;
  pattern_code: string | null;
  params: Record<string, string> | null;
  status: SmsLogStatus;
  provider_message_id: string | null;
  error_code: string | null;
  error_message: string | null;
  order_id: string | null;
  created_at: string | null;
}

export interface SmsStats {
  sentToday: number;
  failed24h: number;
}

export interface SmsEnvSummary {
  melipayamak: {
    configured: boolean;
    hasUsername: boolean;
    hasPassword: boolean;
    from: string;
  };
}

/** پاسخ کامل GET تنظیمات (با آمار و وضعیت env) */
export interface SmsSettingsBundle {
  settings: SmsSettings;
  stats: SmsStats | null;
  env: SmsEnvSummary | null;
}

export interface SmsProviderCheckResult {
  success: boolean;
  configured?: boolean;
  credit?: number;
  message: string;
}

export interface SmsSendEventResult {
  success: boolean;
  status: SmsLogStatus;
  reason?: string;
  provider?: string;
  providerMessageId?: string;
  errorCode?: string;
  errorMessage?: string;
  message: string;
}
