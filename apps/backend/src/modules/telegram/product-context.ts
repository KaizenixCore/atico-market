/**
 * F13.2 PHASE 1 — لایهٔ دادهٔ محصول (سازندهٔ واحد context).
 *
 * منبع حقیقت: query.graph (به‌جای retrieveProduct خام).
 *  - تصاویر از product.images (جدول image با rank) + thumbnail.
 *  - قیمت از calculated_price با QueryContext (region/currency) — نه amount خام.
 *  - موجودی از variants با قواعد manage_inventory / allow_backorder / inventory_quantity.
 *  - options از variants.options.
 *
 * ⛔ اگر همهٔ variants calculated_price نداشتند -> priceUnavailable=true
 *    تا publish متوقف شود (هرگز «۰ تومان» پست نشود).
 */
import { QueryContext } from "@medusajs/framework/utils";

export interface BuildContextOptions {
  regionId?: string;
  currencyCode?: string;
  /** سقف طول short_description (پیش‌فرض ۳۰۰) — P2.3 */
  maxShortDesc?: number;
}

export interface ProductPostContext {
  product: any;
  images: string[];
  context: Record<string, unknown>;
  warnings: string[];
  priceUnavailable: boolean;
  prices: { calculated: number; original: number; currency: string; currencyCode: string } | null;
}

/** نرمال‌سازی عدد برای نمایش: جداکنندهٔ هزارگان با ارقام فارسی */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "۰";
  return Math.round(Number(value)).toLocaleString("fa-IR");
}

/**
 * ساخت context محصول برای رندر قالب پست.
 * query: از req.scope.resolve(QUERY) یا container.resolve(QUERY)
 */
export async function buildProductPostContext(
  query: any,
  productId: string,
  opts: BuildContextOptions = {}
): Promise<ProductPostContext> {
  const warnings: string[] = [];

  const fields = [
    "id", "title", "handle", "subtitle", "description", "thumbnail", "status",
    "metadata", // F13.5 P2.1 — short_description در metadata ذخیره می‌شود
    "images.url", "images.rank",
    "categories.name", "categories.handle",
    "collection.title", "type.value", "tags.value",
    "options.title", "options.values.value",
    "variants.id", "variants.title", "variants.sku",
    "variants.manage_inventory", "variants.allow_backorder",
    "variants.inventory_quantity", "variants.options.value",
    "variants.calculated_price.calculated_amount",
    "variants.calculated_price.original_amount",
    "variants.calculated_price.currency_code",
    "variants.calculated_price.calculated_at",
  ];

  const regionId = opts.regionId || (await defaultRegionId(query));
  const currencyCode = opts.currencyCode || (await defaultCurrency(query, regionId));

  let products: any[] = [];
  try {
    const res = await query.graph({
      entity: "product",
      fields,
      filters: { id: productId },
      context: {
        variants: {
          calculated_price: QueryContext({ region_id: regionId, currency_code: currencyCode }),
        },
      },
    });
    products = res.data || [];
  } catch (err: any) {
    warnings.push(`query.product: ${err?.message || "خطا"}`);
  }
  const product = products[0];
  if (!product) throw new Error("محصول یافت نشد");

  // ── تصاویر (P1.1) ──
  const thumb = product.thumbnail || "";
  const imgUrls = (product.images || [])
    .slice()
    .sort((a: any, b: any) => (a.rank ?? 0) - (b.rank ?? 0))
    .map((i: any) => i.url)
    .filter(Boolean);
  const images = [...new Set([thumb, ...imgUrls].filter((u) => typeof u === "string" && u.trim()))];

  // ── قیمت (P1.2) ──
  const variants: any[] = product.variants || [];
  const priced = variants
    .map((v: any) => (v as any).calculated_price)
    .filter((cp: any) => cp && cp.calculated_amount != null);
  let finalPrice: number | null = null;
  let originalPrice: number | null = null;
  let hasDiscount = false;
  let discountPercent = 0;
  let priceRange: string | null = null;

  if (priced.length === 0) {
    warnings.push("هیچ واریانتی قیمت محاسبه‌شده ندارد — ارسال متوقف می‌شود");
  } else {
    const cheapest = [...priced].sort((a: any, b: any) => (a.calculated_amount ?? 0) - (b.calculated_amount ?? 0))[0];
    finalPrice = Number(cheapest.calculated_amount ?? 0);
    originalPrice = Number(cheapest.original_amount ?? cheapest.calculated_amount ?? finalPrice);
    hasDiscount = originalPrice > finalPrice;
    discountPercent = hasDiscount && originalPrice
      ? Math.round((1 - finalPrice / originalPrice) * 100)
      : 0;
    const minCalc = Math.min(...priced.map((p: any) => Number(p.calculated_amount ?? 0)));
    const maxCalc = Math.max(...priced.map((p: any) => Number(p.calculated_amount ?? 0)));
    if (minCalc !== maxCalc && finalPrice === minCalc) {
      priceRange = `از ${formatPrice(minCalc)} تا ${formatPrice(maxCalc)} تومان`;
    }
  }
  const priceUnavailable = priced.length === 0;

  // ── موجودی (P1.3) ──
  const inStock = variants.some((v: any) => {
    if (v.manage_inventory === false) return true;
    if (v.allow_backorder === true) return true;
    return Number(v.inventory_quantity ?? 0) > 0;
  });
  const stock_status = inStock ? "✅ موجود" : "❌ ناموجود";
  const out_of_stock = !inStock;

  // ── options (P1.4) ──
  const optionValueSet = new Set<string>();
  for (const v of variants) {
    for (const o of v.options || []) {
      const val = o.value || o.option?.value || "";
      if (val) optionValueSet.add(String(val));
    }
  }
  const options = [...optionValueSet].slice(0, 5).join("، ");
  const has_options = optionValueSet.size > 0;
  const options_label = product.options?.[0]?.title || "گزینه‌ها";

  // ── دسته/برچسب/برند ──
  const categories = product.categories || [];
  const category = categories.map((c: any) => c.name || "").filter(Boolean).join("، ");
  const tags = (product.tags || []).map((t: any) => t.value || "").filter(Boolean);
  const brand = (product as any).brand?.title || (product as any).brand?.name || (product as any).brand?.value || "";

  const handle = product.handle || product.id;
  const storefront = (process.env.STOREFRONT_URL || "").replace(/\/+$/, "");
  const product_url = storefront ? `${storefront}/ir/products/${handle}` : `/ir/products/${handle}`;

  const ctx: Record<string, unknown> = {
    title: product.title || "",
    title_hashtag: toHashtagLocal(product.title),
    sku: variants[0]?.sku || handle,
    brand,
    price: priceUnavailable ? 0 : finalPrice,
    final_price: priceUnavailable ? 0 : finalPrice,
    original_price: priceUnavailable ? 0 : originalPrice,
    discount_percent: hasDiscount ? discountPercent : 0,
    has_discount: hasDiscount,
    price_range: priceRange || "",
    currency: "تومان",
    short_description: resolveShortDescription(product, opts.maxShortDesc || 300),
    full_description: product.description || "",
    category,
    category_hashtags: category.split("، ").filter(Boolean).map((c) => `#${c.trim().replace(/\s+/g, "_")}`).join(" "),
    tags: tags.join("، "),
    options: has_options ? options : "",
    options_label: has_options ? options_label : "",
    has_options,
    variants_summary: `${variants.length} گزینه`,
    stock_status,
    out_of_stock,
    product_url,
    images,
  };

  return {
    product,
    images,
    context: ctx,
    warnings,
    priceUnavailable,
    prices: priceUnavailable
      ? null
      : { calculated: finalPrice!, original: originalPrice!, currency: "تومان", currencyCode: currencyCode || "irr" },
  };
}

/**
 * F13.5 P2.1/P2.2 — استخراج short_description با زنجیرهٔ اولویت:
 *   metadata.short_description → metadata.shortDescription → subtitle → خلاصهٔ description
 * نرمال‌سازی: strip HTML، &nbsp;، فشرده‌سازی فاصله/خط، trim؛ سپس cut روی مرز کلمه
 * به سقف maxLen (خروجی متن ساده، caller escape می‌کند).
 */
export function resolveShortDescription(product: any, maxLen: number): string {
  const meta = (product?.metadata && typeof product.metadata === "object" ? product.metadata : {}) as Record<string, unknown>;
  const candidates: unknown[] = [
    meta.short_description,
    meta.shortDescription,
    (meta as any).subtitle,
    product?.subtitle,
  ];
  let raw = candidates.map((c) => (typeof c === "string" ? c : "")?.trim()).find((c) => c && c.length > 0) || "";

  // fallback: خلاصهٔ description (بعد از strip) — اول non-empty جمله
  if (!raw && product?.description) {
    const stripped = product.description.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
    if (stripped) {
      const s = stripped.split(/[.!?؟\n]/)[0].trim();
      raw = s || stripped;
    }
  }
  if (!raw) return "";

  // نرمال‌سازی
  let out = String(raw).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  out = out.replace(/\s+/g, " ").trim();

  const limit = Math.max(20, Number(maxLen) || 300);
  if (out.length <= limit) return out;
  let cut = limit;
  while (cut > Math.floor(limit * 0.8) && !/\s/.test(out[cut])) cut--;
  if (cut <= Math.floor(limit * 0.8)) cut = limit;
  return out.slice(0, cut).replace(/\s+$/, "") + "…";
}

function toHashtagLocal(title: unknown): string {
  const t = String(title ?? "")
    .replace(/[^a-zA-Z0-9\u0600-\u06FF\s]/g, "")
    .trim();
  return t ? `#${t.replace(/\s+/g, "_")}` : "";
}

/** region پیش‌فرض: اول region با ارز ایران (irr)، وگرنه اولین region فعال */
async function defaultRegionId(query: any): Promise<string | undefined> {
  try {
    const res = await query.graph({ entity: "region", fields: ["id", "currency_code"], pagination: { take: 3 } });
    const regions = res.data || [];
    const irr = regions.find((r: any) => (r.currency_code || "").toLowerCase() === "irr");
    return (irr || regions[0])?.id;
  } catch {
    return undefined;
  }
}

async function defaultCurrency(query: any, regionId?: string): Promise<string | undefined> {
  try {
    const res = await query.graph({
      entity: "region",
      fields: ["currency_code"],
      filters: regionId ? { id: regionId } : {},
      pagination: { take: 1 },
    });
    return res.data?.[0]?.currency_code || "irr";
  } catch {
    return "irr";
  }
}