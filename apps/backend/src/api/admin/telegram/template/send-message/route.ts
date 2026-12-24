import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * POST /admin/telegram/template/send-message
 * body: { productId?, chatId?, force? }  (force پیش‌فرض false => dedup/upsert فعال)
 * resolution order (B.2): productId از UI → اولین محصول published → خطای فارسی.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { productId, chatId, force } = (req.body || {}) as { productId?: string; chatId?: string; force?: boolean };

  const productModule = req.scope.resolve(Modules.PRODUCT);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);

  // ── بدون productId: اولین محصول published با thumbnail ──
  if (!productId) {
    const published = await productModule.listProducts(
      { status: "published" },
      { take: 50, select: ["id", "thumbnail"] }
    );
    const withThumb = (published as any[])?.filter((p) => p.thumbnail) || [];
    const pid = withThumb[0]?.id || (published as any[])?.[0]?.id;
    if (!pid) {
      return res.status(400).json({
        message: "هیچ محصول منتشرشده‌ای یافت نشد — ابتدا یک محصول ایجاد کنید",
      });
    }
    try {
      const result = await service.publishProduct(query, pid, { force: Boolean(force), chatId });
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ message: String(err?.message || "خطا در ارسال تست"), code: err?.code || "UNKNOWN" });
    }
  }

  try {
    const result = await service.publishProduct(query, productId, { force: Boolean(force), chatId });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در ارسال تست"), code: err?.code || "UNKNOWN" });
  }
}