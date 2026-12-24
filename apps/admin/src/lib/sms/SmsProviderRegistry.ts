// ─── SMS Provider Registry ─────────────────────────────────────────────────
// ثبت و مدیریت ارائه‌دهندگان سرویس پیامک

import type { SmsProvider } from './types';
import { ippanelProvider } from './providers/ippanel';
import { melipayamakProvider } from './providers/melipayamak';

/**
 * ریجستری مرکزی تمام providerهای پیامک
 * برای اضافه کردن provider جدید، فقط کافی است:
 * ۱. یک فایل جدید در providers/ بسازید
 * ۲. provider را به این ریجستری اضافه کنید
 */
class SmsProviderRegistry {
  private providers: Map<string, SmsProvider> = new Map();

  constructor() {
    // ثبت providerهای موجود
    this.register(ippanelProvider);
    this.register(melipayamakProvider);
  }

  /**
   * ثبت یک provider جدید
   */
  register(provider: SmsProvider): void {
    if (this.providers.has(provider.id)) {
      console.warn(`Provider '${provider.id}' قبلاً ثبت شده است.`);
      return;
    }
    this.providers.set(provider.id, provider);
  }

  /**
   * دریافت یک provider با شناسه
   */
  get(id: string): SmsProvider | undefined {
    return this.providers.get(id);
  }

  /**
   * دریافت لیست همه providerها
   */
  getAll(): SmsProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * دریافت اولین provider (پیش‌فرض)
   */
  getDefault(): SmsProvider {
    return this.providers.values().next().value || ippanelProvider;
  }
}

// یک نمونه singleton از ریجستری
export const smsProviderRegistry = new SmsProviderRegistry();

export { SmsProviderRegistry };