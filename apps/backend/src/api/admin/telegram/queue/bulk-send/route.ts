import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * POST /admin/telegram/queue/bulk-send
 * body: { product_ids: string[] }
 * ارسال/بروزرسانی گروهی — همه از طریق publishProduct (Single Source).
 * حداکثر ۱ پیام در ثانیه (rate limit تلگرام).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { product_ids } = (req.body || {}) as { product_ids?: string[] };
  const ids = Array.isArray(product_ids) ? product_ids.filter((x) => typeof x === "string" && x.trim()).slice(0, 50) : [];
  if (ids.length === 0) return res.status(400).json({ message: "product_ids خالی است" });

  const results: { id: string; status: string; plan?: string; reason?: string }[] = [];
  for (const id of ids) {
    try {
      const r = await service.publishProduct(query, id, { force: false });
      results.push({ id, status: r.status, plan: r.plan, reason: r.reason });
    } catch (err: any) {
      results.push({ id, status: "failed", reason: String(err?.message || err?.code || "خطا").slice(0, 200) });
    }
    // فاصله ۱ ثانیه بین پست‌ها (rate limit)
    await new Promise((r) => setTimeout(r, 1000));
  }
  res.json({ results });
}