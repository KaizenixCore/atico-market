import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";

/**
 * GET /store/locales
 *
 * Returns available locales for the storefront
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  res.json({
    locales: [
      {
        code: "fa",
        name: "فارسی",
        direction: "rtl",
        default: true,
      },
      {
        code: "en",
        name: "English",
        direction: "ltr",
        default: false,
      },
    ],
  });
}