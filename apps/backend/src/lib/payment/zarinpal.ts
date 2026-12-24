import type {
  ZarinpalConfig,
  CreatePaymentParams,
  ZarinpalPaymentRequest,
  ZarinpalPaymentResponse,
  ZarinpalVerifyRequest,
  ZarinpalVerifyResponse,
  ZarinpalInquiryResponse,
  ZarinpalReverseResponse,
  ZarinpalRefundRequest,
  ZarinpalRefundResponse,
  ZarinpalCartData,
} from "./types";

/**
 * Zarinpal Service — Server-Side Only
 *
 * ⚠️ All payment operations MUST be done server-side, NEVER on frontend.
 * ⚠️ This file should NEVER be imported in admin/storefront frontend code.
 *
 * Document: https://docs.zarinpal.com/paymentGateway/
 */
export class ZarinpalService {
  private config: ZarinpalConfig;
  private baseUrl: string;

  constructor(config: ZarinpalConfig) {
    this.config = config;
    this.baseUrl = config.sandbox
      ? "https://sandbox.zarinpal.com"
      : "https://payment.zarinpal.com";
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getPaymentUrl(authority: string): string {
    return `${this.baseUrl}/pg/StartPay/${authority}`;
  }

  /**
   * Step 1: Create payment transaction
   */
  async createPayment(params: CreatePaymentParams): Promise<ZarinpalPaymentResponse> {
    const amountInRial =
      this.config.currency === "IRT" ? params.amount * 10 : params.amount;

    const cartData: ZarinpalCartData | undefined = params.cart_items
      ? {
          items: params.cart_items,
          added_costs: params.shipping_cost
            ? { transport: params.shipping_cost }
            : undefined,
          deductions: params.discount
            ? { discount: params.discount }
            : undefined,
        }
      : undefined;

    const body: ZarinpalPaymentRequest = {
      merchant_id: this.config.merchant_id,
      amount: amountInRial,
      currency: this.config.currency,
      callback_url: params.callback_url,
      description:
        params.description ||
        `پرداخت سفارش #${params.order_id} در آتیکو مارکت`,
      metadata: {
        mobile: params.customer_mobile,
        email: params.customer_email,
        order_id: params.order_id,
        auto_verify: this.config.auto_verify,
      },
      cart_data: cartData,
    };

    const response = await fetch(`${this.baseUrl}/pg/v4/payment/request.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Zarinpal API error (${response.status}): ${errorBody}`);
    }

    return response.json();
  }

  /**
   * Step 3: Verify payment transaction
   */
  async verifyPayment(
    authority: string,
    amount: number
  ): Promise<ZarinpalVerifyResponse> {
    const amountInRial =
      this.config.currency === "IRT" ? amount * 10 : amount;

    const body: ZarinpalVerifyRequest = {
      merchant_id: this.config.merchant_id,
      amount: amountInRial,
      authority,
    };

    const response = await fetch(`${this.baseUrl}/pg/v4/payment/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Zarinpal verify error (${response.status}): ${errorBody}`);
    }

    return response.json();
  }

  /**
   * Inquiry about payment status
   */
  async inquiryPayment(authority: string): Promise<ZarinpalInquiryResponse> {
    const response = await fetch(
      `${this.baseUrl}/pg/v4/payment/inquiry.json?merchant_id=${this.config.merchant_id}&authority=${authority}`,
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      }
    );

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Zarinpal inquiry error (${response.status}): ${errorBody}`);
    }

    return response.json();
  }

  /**
   * Reverse a payment (within 30 minutes)
   */
  async reversePayment(authority: string): Promise<ZarinpalReverseResponse> {
    const response = await fetch(
      `${this.baseUrl}/pg/v4/payment/reverse.json`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant_id: this.config.merchant_id,
          authority,
        }),
      }
    );

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Zarinpal reverse error (${response.status}): ${errorBody}`);
    }

    return response.json();
  }

  /**
   * Refund a payment
   */
  async refundPayment(params: ZarinpalRefundRequest): Promise<ZarinpalRefundResponse> {
    const amountInRial =
      this.config.currency === "IRT" ? params.amount * 10 : params.amount;

    const response = await fetch(
      `${this.baseUrl}/pg/v4/payment/refund.json`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant_id: this.config.merchant_id,
          session_id: params.session_id,
          amount: amountInRial,
          reason: params.reason,
        }),
      }
    );

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Zarinpal refund error (${response.status}): ${errorBody}`);
    }

    return response.json();
  }
}