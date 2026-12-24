// ─── Zarinpal Types ──────────────────────────────────────────────────────────

export type ZarinpalCurrency = "IRT" | "IRR";

export interface ZarinpalConfig {
  merchant_id: string;
  sandbox: boolean;
  currency: ZarinpalCurrency;
  auto_verify: boolean;
  description_template: string;
}

export interface CodConfig {
  title: string;
  description: string;
}

export interface PaymentProviderSettings {
  enabled: boolean;
  config: ZarinpalConfig | CodConfig;
}

export interface PaymentSettings {
  zarinpal: PaymentProviderSettings;
  cod: PaymentProviderSettings;
  bank_mellat: PaymentProviderSettings;
}

// ─── Zarinpal API Interfaces ─────────────────────────────────────────────────

export interface ZarinpalCartItem {
  item_name: string;
  item_amount: number;
  item_count: number;
  item_amount_sum: number;
}

export interface ZarinpalCartData {
  items: ZarinpalCartItem[];
  added_costs?: {
    transport: number;
  };
  deductions?: {
    discount: number;
  };
}

export interface CreatePaymentParams {
  amount: number;
  order_id: string;
  callback_url: string;
  customer_mobile?: string;
  customer_email?: string;
  description?: string;
  cart_items?: ZarinpalCartItem[];
  shipping_cost?: number;
  discount?: number;
}

export interface ZarinpalPaymentRequest {
  merchant_id: string;
  amount: number;
  currency: string;
  callback_url: string;
  description: string;
  metadata: {
    mobile?: string;
    email?: string;
    order_id: string;
    auto_verify: boolean;
  };
  cart_data?: ZarinpalCartData;
}

export interface ZarinpalPaymentResponse {
  data: {
    code: number;
    authority: string;
    fee: number;
    message?: string;
  };
  errors?: ZarinpalError[];
}

export interface ZarinpalVerifyRequest {
  merchant_id: string;
  amount: number;
  authority: string;
}

export interface ZarinpalVerifyResponse {
  data: {
    code: number;
    ref_id: number;
    card_pan: string;
    fee: number;
    message?: string;
  };
  errors?: ZarinpalError[];
}

export interface ZarinpalInquiryResponse {
  data: {
    code: number;
    status: string;
    ref_id?: number;
    card_pan?: string;
    amount?: number;
    message?: string;
  };
  errors?: ZarinpalError[];
}

export interface ZarinpalReverseResponse {
  data: {
    code: number;
    message?: string;
  };
  errors?: ZarinpalError[];
}

export interface ZarinpalRefundRequest {
  session_id: string;
  amount: number;
  reason: string;
}

export interface ZarinpalRefundResponse {
  data: {
    code: number;
    ref_id?: number;
    message?: string;
  };
  errors?: ZarinpalError[];
}

export interface ZarinpalError {
  code: string;
  message: string;
  validations?: Record<string, string>;
}

// ─── Error Codes ─────────────────────────────────────────────────────────────

export const ZARINPAL_ERRORS: Record<string, string> = {
  "-9": "خطای اعتبارسنجی - اطلاعات ناقص",
  "-10": "IP یا Merchant ID اشتباه است",
  "-11": "Merchant ID فعال نیست",
  "-14": "Callback URL با دامنه درگاه مغایرت دارد",
  "-15": "درگاه تعلیق شده است",
  "-50": "مبلغ Verify با مبلغ اولیه متفاوت است",
  "-51": "پرداخت ناموفق بوده",
  "-54": "Authority نامعتبر است",
  "100": "موفق",
  "101": "قبلاً Verify شده",
};

export function getZarinpalErrorMessage(code: number): string {
  return ZARINPAL_ERRORS[String(code)] || `خطای ناشناخته (کد: ${code})`;
}

// ─── Payment Store API Interfaces ────────────────────────────────────────────

export interface PaymentStoreRequest {
  provider_id: string;
  data: Record<string, unknown>;
}

export interface PaymentSession {
  id: string;
  cart_id: string;
  provider_id: string;
  data: Record<string, unknown>;
  status: "pending" | "authorized" | "captured" | "failed" | "canceled";
  amount: number;
  created_at: string;
  updated_at: string;
}

export interface PaymentCollection {
  id: string;
  currency_code: string;
  amount: number;
  status: "not_paid" | "awaiting" | "authorized" | "partially_captured" | "captured" | "partially_refunded" | "refunded" | "canceled";
  payment_sessions: PaymentSession[];
  created_at: string;
  updated_at: string;
}