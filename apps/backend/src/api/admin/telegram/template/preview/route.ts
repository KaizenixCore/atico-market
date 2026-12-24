import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../../../../../modules/modules";

/**
 * POST /admin/telegram/template/preview
 * body: { productId?, template? }
 * بدون ارسال؛ فقط رندر + سایز + keyboard + sendPlan.
 * resolution order (B.2): productId از UI → اولین محصول published → fake product برای preview.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const { productId, template } = (req.body || {}) as { productId?: string; template?: any };

  const productModule = req.scope.resolve(Modules.PRODUCT);
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);

  // 1) productId ارسالی از UI
  let pid: string | undefined = productId;

  // 2) اولین محصول published (با اولویت داشتن thumbnail)
  if (!pid) {
    const published = await productModule.listProducts(
      { status: "published" },
      { take: 20, select: ["id", "thumbnail"] }
    );
    const withThumb = (published || []).find((p: any) => p.thumbnail);
    pid = (withThumb || published?.[0])?.id;
  }

  // 3) هیچ محصولی → fake product (فقط preview)
  try {
    if (pid) {
      const preview = await service.previewProductPost(query, pid, template);
      res.json(preview);
    } else {
      const preview = await service.previewFakeProduct(template);
      res.json(preview);
    }
  } catch (err: any) {
    res.status(422).json({ message: String(err?.message || "خطا در پیش‌نمایش") });
  }
}