import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * GET /admin/telegram/queue
 *   page, limit, status(all|pending|sent|failed|posted|not_posted), q, category, sort, dir
 *   پاسخ: { items, total, page, limit, pageCount, counts:{posted,notPosted,failed} }
 * POST /admin/telegram/queue — افزودن دستی یک محصول به صف ({ product_id })
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const q = (req.query || {}) as Record<string, string | undefined>;

  const page = Math.max(Number(q.page) || 1, 1);
  const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 100);
  const status = q.status || "all";
  const search = (q.q || "").trim();
  const category = (q.category || "").trim();
  const sort = q.sort || "created_at";
  const dir = q.dir === "asc" ? "ASC" : "DESC";

  try {
    const result = await service.listQueueV2(query, {
      page, limit, status, search, category, sort, dir,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در دریافت صف") });
  }
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { product_id } = (req.body || {}) as { product_id?: string };
  if (!product_id || typeof product_id !== "string" || !product_id.trim()) {
    return res.status(400).json({ message: "product_id الزامی است" });
  }

  try {
    const productModule = req.scope.resolve(Modules.PRODUCT);
    const [product] = await productModule.listProducts(
      { id: product_id },
      { take: 1, select: ["id", "title", "thumbnail", "handle"] }
    );
    if (!product) {
      return res.status(404).json({ message: "محصول یافت نشد" });
    }
    const result = await service.enqueueProductSnapshot({
      product_id: product.id,
      title: product.title,
      thumbnail: product.thumbnail || null,
      handle: product.handle || null,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در افزودن به صف") });
  }
}