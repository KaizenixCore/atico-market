import { AbstractPaymentProvider } from "@medusajs/framework/utils"

import { verifiedPaymentSession } from "../../lib/zarinpal-persist"

class ZarinpalPaymentProviderService extends AbstractPaymentProvider {
  static identifier = "zarinpal"
  static PROVIDER = "zarinpal"

  // Disable account holder — Zarinpal doesn't support it
  static capabilities = {
    supports_account_holder: false,
  }

  /**
   * Initiate payment session — called when createPaymentSession is invoked
   * Returns a payment object with the session amount
   */
  async initiatePayment(input: {
    payment_collection_id: string
    provider_id: string
    amount: number
    currency_code: string
    data?: Record<string, any>
    context?: Record<string, any>
  }): Promise<any> {
    
    // The amount comes from payment_collection which we fetch in route.ts
    const amount = input.amount || 0
    const currency_code = input.currency_code || "IRR"
    
    console.log(`[Zarinpal Provider] initiatePayment amount=${amount} currency=${currency_code}`)

    return {
      id: `zp_session_${Date.now()}`,
      amount,
      currency_code,
      status: "pending",
      data: {
        status: "pending",
        amount,
        currency_code,
      },
    }
  }

  /**
   * Authorize payment — called when payment needs to be authorized
   * For Zarinpal, we don't need to do anything here (redirect happens in checkout)
   */
  async authorizePayment(input: {
    context?: { idempotency_key?: string }
    payment_id: string
    amount: number
    currency_code: string
    data?: Record<string, any>
  }): Promise<any> {
    
    const sessionId = verifiedPaymentSession.getStore()
    if (!sessionId || input.context?.idempotency_key !== sessionId) {
      return { status: "pending", data: input.data || {} }
    }
    return {
      id: input.payment_id,
      amount: input.amount,
      currency_code: input.currency_code,
      status: "authorized",
      data: {
        ...(input.data || {}),
        status: "authorized",
      },
    }
  }

  /**
   * Capture payment — called with the actual amount to capture
   * This is where Medusa expects the capture to happen
   */
  async capturePayment(input: {
    payment_id: string
    amount: number
    currency_code: string
    data?: Record<string, any>
  }): Promise<any> {
    
    // Medusa captures call capturePayment with amount inside input.data.amount (nested)
    // instead of input.amount (top-level). Read from data.amount first, then fallback.
    const amount = input.data?.amount || input.amount || 0
    
    console.log(`[Zarinpal Provider] capturePayment amount=${amount}`)

    return {
      id: input.payment_id,
      amount,
      currency_code: input.currency_code,
      status: "captured",
      data: {
        ...(input.data || {}),
        status: "captured",
        captured_at: new Date().toISOString(),
      },
    }
  }

  async cancelPayment(input: {
    payment_id: string
    data?: Record<string, any>
  }): Promise<any> {
    return {
      id: input.payment_id,
      status: "canceled",
      data: { ...(input.data || {}), status: "canceled" },
    }
  }

  async deletePayment(input: {
    payment_id: string
    data?: Record<string, any>
  }): Promise<any> {
    return { data: {} }
  }

  async getPaymentStatus(input: {
    payment_id: string
    data?: Record<string, any>
  }): Promise<any> {
    const data = input.data || {}
    return {
      id: input.payment_id,
      status: data.status || "pending",
      data,
    }
  }

  async refundPayment(input: {
    payment_id: string
    amount: number
    data?: Record<string, any>
  }): Promise<any> {
    return {
      id: input.payment_id,
      amount: input.amount,
      status: "refunded",
      data: { ...(input.data || {}), status: "refunded" },
    }
  }

  async retrievePayment(input: {
    payment_id: string
    data?: Record<string, any>
  }): Promise<any> {
    const data = input.data || {}
    return {
      id: input.payment_id,
      amount: data.amount || 0,
      currency_code: data.currency_code || "IRR",
      status: data.status || "pending",
      data,
    }
  }

  async updatePayment(input: any): Promise<any> {
    return {
      id: input.id || input.payment_id,
      status: "pending",
      data: { ...(input.data || {}) },
    }
  }

  async getWebhookActionAndData(input: any): Promise<any> {
    return { action: "not_supported" }
  }

  async createAccountHolder(input: any): Promise<any> {
    // Zarinpal doesn't have account holders; no-op
    return {
      id: "",
      data: {},
    }
  }

  async deleteAccountHolder(input: any): Promise<any> {
    return {}
  }
}

export default ZarinpalPaymentProviderService
