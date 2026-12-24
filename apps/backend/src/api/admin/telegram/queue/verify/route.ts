import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * POST /admin/telegram/queue/verify
 * body: { product_ids: string[] }  (حداکثر ۲۵)
 * بازبینی وضعیت کانال برای ردیف‌های صفحهٔ جاری — rate-limited (TTL ۵ دقیقه، ≥۱۲۰ms).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { product_ids } = (req.body || {}) as { product_ids?: string[] };
  const ids = Array.isArray(product_ids) ? product_ids.filter((x) => typeof x === "string" && x.trim()).slice(0, 25) : [];
  if (ids.length === 0) return res.status(400).json({ message: "product_ids خالی است" });
  try {
    res.json(await service.verifyQueuePosts(query, ids));
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در بازبینی وضعیت کانال") });
  }
}