/**
 * Zarinpal Service — Frontend Safe Utilities Only
 *
 * ⚠️ All real payment API calls are done server-side via backend routes.
 * ⚠️ This file contains ONLY validation helpers, no fetch to zarinpal.com
 */

// ─── Merchant ID Validation ─────────────────────────────────────────────────

/**
 * Validate Merchant ID format (UUID v4)
 * This is the only frontend-safe operation
 */
export function validateMerchantId(merchantId: string): boolean {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(merchantId);
}

// ─── Payment URL Builder (pure function, no fetch) ───────────────────────────

/**
 * Build the Zarinpal payment start URL
 * This is a pure URL builder, no network request
 */
export function buildPaymentStartUrl(
  sandbox: boolean,
  authority: string
): string {
  const baseUrl = sandbox
    ? "https://sandbox.zarinpal.com"
    : "https://payment.zarinpal.com";
  return `${baseUrl}/pg/StartPay/${authority}`;
}