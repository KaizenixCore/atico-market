import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { Modules } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../modules/modules";

/**
 * F13 — هنگام ایجاد محصول جدید، اگر ماژول تلگرام فعال و دسته‌ی محصول
 * در لیست دسته‌های انتخاب‌شده باشد، محصول به صف ارسال اضافه می‌شود.
 * بدون N+1: فقط یک in-batch query برای خودِ محصول.
 */
export default async function telegramProductCreatedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  try {
    const service = container.resolve(MODULES_MODULE) as any;

    const active = await service.isTelegramActive();
    if (!active) return;

    const config = await service.getTelegramConfig();
    const enabledIds = new Set(
      config.categories.filter((c: any) => c.enabled).map((c: any) => c.id)
    );
    if (enabledIds.size === 0) return;

    const productModule = container.resolve(Modules.PRODUCT) as any;
    const [product] = await productModule.listProducts(
      { id: data.id },
      {
        take: 1,
        select: ["id", "title", "thumbnail", "handle"],
        relations: { categories: true },
      }
    );
    if (!product) return;

    const categoryIds: string[] = Array.isArray(product.categories)
      ? product.categories.map((c: any) => c.id)
      : [];
    const matched = categoryIds.some((id) => enabledIds.has(id));
    if (!matched) return;

    await service.enqueueProductSnapshot({
      product_id: product.id,
      title: product.title,
      thumbnail: product.thumbnail || null,
      handle: product.handle || null,
    });
  } catch (err: any) {
    console.error(
      "[telegram] product.created handler failed:",
      err?.message
    );
  }
}

export const config: SubscriberConfig = {
  event: "product.created",
};