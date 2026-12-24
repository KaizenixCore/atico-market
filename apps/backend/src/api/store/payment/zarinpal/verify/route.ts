/**
 * Moved to /payment/zarinpal/verify
 *
 * This endpoint was at /store which required publishable key.
 * Zarinpal callback cannot send publishable key.
 *
 * See: /payment/zarinpal/verify/route.ts
 */
export async function GET() {
  return new Response(null, { status: 410, statusText: "Gone" });
}