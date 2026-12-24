// ─── IPPanel Provider Definition ───────────────────────────────────────────
// مطابق مستندات رسمی IPPanel Edge API
// Base URL: https://edge.ippanel.com/v1

import type { SmsProvider } from '../types';

export const ippanelProvider: SmsProvider = {
  id: 'ippanel',
  name: 'IPPanel',
  description: 'سرویس پیامک ابری IPPanel با پشتیبانی از پترن و OTP',
  icon: 'MessageSquare',
  defaultBaseUrl: 'https://edge.ippanel.com/v1',
  supportsPattern: true,
  supportsOtp: true,
  supportsTest: true,
  supportsFetchPatterns: true,

  fields: [
    {
      name: 'apiKey',
      label: 'کلید API',
      type: 'password',
      placeholder: 'کلید API را از بخش کلیدهای دسترسی IPPanel وارد کنید',
      dir: 'ltr',
      required: true,
      hint: 'کلید فعلی ذخیره شده است. برای تغییر، مقدار جدید وارد کنید.',
    },
    {
      name: 'senderNumber',
      label: 'شماره فرستنده',
      type: 'text',
      placeholder: '+983000505',
      dir: 'ltr',
      required: true,
      hint: 'شماره خط اختصاصی یا خط خدماتی IPPanel',
    },
    {
      name: 'baseUrl',
      label: 'Base URL (اختیاری)',
      type: 'text',
      placeholder: 'https://edge.ippanel.com/v1',
      dir: 'ltr',
      defaultValue: 'https://edge.ippanel.com/v1',
      hint: 'در صورت استفاده از API شخصی‌سازی شده',
    },
  ],
};