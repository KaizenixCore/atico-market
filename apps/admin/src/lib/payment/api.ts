import { adminApiFetch } from '../medusa-client';
import type { PaymentSettings } from './types';

/**
 * Get payment settings from dedicated backend route
 * GET /admin/payment/settings
 * ⚠️ This goes to our route, NOT to /admin/store
 */
export async function getPaymentSettings(): Promise<PaymentSettings | null> {
  try {
    const response = await adminApiFetch<{
      payment_settings: PaymentSettings | null;
    }>('/admin/payment/settings', { method: 'GET' });

    return response.payment_settings || null;
  } catch (error: any) {
    const msg = error?.message || 'خطا در دریافت تنظیمات پرداخت';
    console.error('[Payment API] getPaymentSettings failed:', {
      message: msg,
      status: error?.status,
      response: error?.response,
    });
    return null;
  }
}

/**
 * Save payment settings via dedicated backend route
 * POST /admin/payment/settings
 * ⚠️ This goes to our route with { payment_settings: {...} }, NOT to /admin/store
 */
export async function savePaymentSettings(
  settings: PaymentSettings
): Promise<{ success: boolean; message: string }> {
  try {
    const response = await adminApiFetch<{
      success: boolean;
      message: string;
      payment_settings: PaymentSettings;
    }>('/admin/payment/settings', {
      method: 'POST',
      body: JSON.stringify({ payment_settings: settings }),
    });

    return {
      success: response.success,
      message: response.message || 'تنظیمات پرداخت با موفقیت ذخیره شد.',
    };
  } catch (error: any) {
    const msg = error?.message || 'خطا در ذخیره تنظیمات پرداخت';
    console.error('[Payment API] savePaymentSettings failed:', {
      message: msg,
      status: error?.status,
      response: error?.response,
    });
    return { success: false, message: msg };
  }
}

/**
 * Save only Zarinpal settings
 */
export async function saveZarinpalSettings(
  enabled: boolean,
  config: {
    merchant_id: string;
    sandbox: boolean;
    currency: 'IRT' | 'IRR';
    auto_verify: boolean;
    description_template: string;
  }
): Promise<{ success: boolean; message: string }> {
  const currentSettings = await getPaymentSettings();
  const defaults = getDefaultPaymentSettings();

  const newSettings: PaymentSettings = {
    ...defaults,
    ...(currentSettings || {}),
    zarinpal: {
      enabled,
      config,
    },
  };

  return savePaymentSettings(newSettings);
}

/**
 * Save only COD settings
 */
export async function saveCodSettings(
  enabled: boolean,
  config: { title: string; description: string }
): Promise<{ success: boolean; message: string }> {
  const currentSettings = await getPaymentSettings();
  const defaults = getDefaultPaymentSettings();

  const newSettings: PaymentSettings = {
    ...defaults,
    ...(currentSettings || {}),
    cod: {
      enabled,
      config,
    },
  };

  return savePaymentSettings(newSettings);
}

/**
 * Test Zarinpal connection via backend (no direct browser→zarinpal request)
 * POST /admin/payment/zarinpal/test
 */
export async function testZarinpalConnection(params: {
  merchant_id: string;
  sandbox: boolean;
  currency: string;
}): Promise<{
  success: boolean;
  code?: number;
  authority?: string;
  message: string;
}> {
  try {
    const response = await adminApiFetch<{
      success: boolean;
      code?: number;
      authority?: string;
      message: string;
    }>('/admin/payment/zarinpal/test', {
      method: 'POST',
      body: JSON.stringify(params),
    });

    return response;
  } catch (error: any) {
    const msg = error?.message || 'خطا در تست اتصال';
    console.error('[Payment API] testZarinpalConnection failed:', {
      message: msg,
      status: error?.status,
    });
    return { success: false, message: msg };
  }
}

/**
 * Get default payment settings
 */
export function getDefaultPaymentSettings(): PaymentSettings {
  return {
    zarinpal: {
      enabled: false,
      config: {
        merchant_id: '',
        sandbox: true,
        currency: 'IRT',
        auto_verify: true,
        description_template: 'پرداخت سفارش #{order_id} در آتیکو مارکت',
      },
    },
    cod: {
      enabled: true,
      config: {
        title: 'پرداخت در محل',
        description: 'مبلغ هنگام تحویل دریافت می‌شود',
      },
    },
    bank_mellat: {
      enabled: false,
      config: {
        title: 'درگاه ملت',
        description: 'پرداخت با درگاه بانک ملت',
      },
    },
  };
}