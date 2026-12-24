// ─── Melipayamak Provider Definition (پشتیبان) ───────────────────────────────
// اعتبارنامه‌ها از env سرور خوانده می‌شوند (MELIPAYAMAK_USERNAME/PASSWORD/FROM)
// و در پنل فقط نمایش داده می‌شوند. ارسال به‌صورت متن روی خط خدماتی است.

import type { SmsProvider } from '../types';

export const melipayamakProvider: SmsProvider = {
  id: 'melipayamak',
  name: 'ملی‌پیامک',
  description: 'سرویس پشتیبان برای ارسال متن رندرشده روی خط خدماتی',
  icon: 'Send',
  defaultBaseUrl: 'https://rest.payamak-panel.com',
  supportsPattern: false,
  supportsOtp: false,
  supportsTest: true,
  supportsFetchPatterns: false,

  fields: [
    {
      name: 'username',
      label: 'نام کاربری',
      type: 'text',
      dir: 'ltr',
      hint: 'از طریق env سرور تنظیم می‌شود (MELIPAYAMAK_USERNAME)',
    },
    {
      name: 'password',
      label: 'رمز عبور',
      type: 'password',
      dir: 'ltr',
      hint: 'از طریق env سرور تنظیم می‌شود (MELIPAYAMAK_PASSWORD)',
    },
    {
      name: 'from',
      label: 'شماره خط',
      type: 'text',
      dir: 'ltr',
      hint: 'از طریق env سرور تنظیم می‌شود (MELIPAYAMAK_FROM)',
    },
  ],
};
