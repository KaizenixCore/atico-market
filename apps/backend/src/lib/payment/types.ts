// ─── Zarinpal Types (Backend) ──────────────────────────────────────────────

export type ZarinpalCurrency = "IRT" | "IRR";

export interface ZarinpalConfig {
  merchant_id: string;
  sandbox: boolean;
  currency: ZarinpalCurrency;
  auto_verify: boolean;
  description_template: string;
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

export interface ZarinpalCartItem {
  item_name: string;
  item_amount: number;
  item_count: number;
  item_amount_sum: number;
}

export interface ZarinpalCartData {
  items: ZarinpalCartItem[];
  added_costs?: { transport: number };
  deductions?: { discount: number };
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