import {
  Layers,
  Users,
  Zap,
  Thermometer,
  Droplets,
  Star,
  CheckCircle2,
  Tag,
  type LucideIcon,
} from "lucide-react"
import { toPersianDigits } from "@lib/util/fa-num"
import { HttpTypes } from "@medusajs/types"
import {
  USE_REFERENCE_FIXTURE,
  REFERENCE_PRODUCT,
} from "@modules/products/data/pdp-reference-fixture"
import { BrandLogo } from "@modules/products/components/brand-logo"

type ProductInfoProps = {
  product: HttpTypes.StoreProduct
}

const FEATURE_ICON_MAP: Record<string, LucideIcon> = {
  Layers,
  Users,
  Zap,
  Thermometer,
  Droplets,
}

const ICON_OPTIONS: Record<string, LucideIcon> = {
  Layers,
  Users,
  Zap,
  Thermometer,
  Droplets,
  Sparkles: Layers,
  ShieldCheck: CheckCircle2,
  Clock: Layers,
}

/** ── Reference (fixture) version ── */
function ReferenceProductInfo() {
  const data = REFERENCE_PRODUCT
  return (
    <div dir="rtl" className="flex flex-col gap-4">
      {/* ROW 1: Brand + Product Type */}
      <div className="flex items-center gap-2 flex-wrap">
        {data.brand && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">برند {data.brand}</span>}
        <span className="rounded-full bg-[#f47b20] px-2.5 py-0.5 text-[10px] font-bold text-white">{data.category}</span>
      </div>
      <h1 className="text-xl font-black leading-tight text-[#1a2744] md:text-2xl" data-testid="product-title">{data.title}</h1>
      <p dir="ltr" className="text-right text-sm font-medium text-slate-400">{data.titleEn}</p>

      {/* ROW 2: Category + SKU */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex w-fit items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-sm text-gray-600">
          <Tag className="h-3.5 w-3.5 text-orange-500" /><span>دسته:</span>
          <span className="font-medium text-slate-800">{data.category}</span>
        </div>
        <div className="inline-flex w-fit items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-sm text-gray-600">
          <span>شناسه محصول:</span>
          <code dir="ltr" className="font-mono text-sm text-slate-700">{data.sku || "NINJA-AF400-001"}</code>
        </div>
      </div>

      {/* ROW 3: Rating + Stock */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <div className="relative inline-flex" dir="ltr">
            <div className="flex">{[1, 2, 3, 4, 5].map(i => <Star key={i} className="h-3 w-3 fill-slate-200 text-slate-200" />)}</div>
            <div className="absolute inset-0 flex overflow-hidden" style={{ width: `${(data.rating / 5) * 100}%` }}>
              {[1, 2, 3, 4, 5].map(i => <Star key={i} className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />)}
            </div>
          </div>
          <span className="text-xs font-bold text-slate-800">{toPersianDigits(data.rating)}</span>
          <span className="text-[11px] text-slate-500">({toPersianDigits(data.reviewCount)} نظر)</span>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </span>
          {data.stockStatus}
        </span>
      </div>

      {/* ROW 4: Description */}
      <p className="text-sm leading-relaxed text-slate-600">{data.description}</p>

      {/* ROW 5: Feature highlights */}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {data.features.map((feat) => {
          const Icon = FEATURE_ICON_MAP[feat.icon] ?? Layers
          return (
            <li key={feat.label} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-orange-100 text-[#f47b20]">
                <Icon className="h-3 w-3" strokeWidth={2.5} />
              </span>
              <span className="text-[11px] font-medium text-slate-700">{feat.label}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** ── Real data version (reordered layout) ── */
function RealProductInfo({ product }: { product: HttpTypes.StoreProduct }) {
  const category = product.categories?.[0]?.name
  const collection = product.collection?.title
  const metadata = product.metadata as Record<string, string> | undefined
  const brand = collection || metadata?.brand || metadata?.brand_name || undefined
  const brandLogoUrl = metadata?.brand_logo_url || undefined
  const titleEn = metadata?.title_en || metadata?.titleEn || undefined
  const rating = metadata?.rating ? parseFloat(metadata.rating) : undefined
  const reviewCount = metadata?.review_count ? parseInt(metadata.review_count, 10) : undefined
  const subtitleEn = metadata?.subtitle_en || metadata?.titleEn || metadata?.title_en || undefined
  const shortDescription = metadata?.short_description || undefined
  const productTypeLabel = metadata?.product_type_label || undefined

  const firstVariant = product.variants?.[0]
  const productSku = firstVariant?.sku || undefined
  const manages = firstVariant?.manage_inventory === true
  const qty = Number(firstVariant?.inventory_quantity || 0)
  const isInStock = !manages || qty > 0

  const rawHighlights = metadata?.highlights
  const highlights: { icon: string; label: string }[] | undefined = Array.isArray(rawHighlights) ? rawHighlights :
    (typeof rawHighlights === 'string' ? (() => { try { return JSON.parse(rawHighlights) } catch { return undefined } })() : undefined)

  const rawFeatures = metadata?.features
  const features: { icon: string; label: string }[] | undefined = Array.isArray(rawFeatures) ? rawFeatures :
    (typeof rawFeatures === 'string' ? (() => { try { return JSON.parse(rawFeatures) } catch { return undefined } })() : undefined)

  return (
    <div dir="rtl" className="flex flex-col gap-3">
      {/* ROW 1: Brand Logo (left) + Chips (right) */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* گروه راست: چیپ برند + چیپ نوع محصول */}
        <div className="flex items-center gap-2 flex-wrap">
          {brand && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">برند {brand}</span>}
          {productTypeLabel && <span className="rounded-full bg-gradient-to-l from-orange-500 to-[#f47b20] px-2.5 py-1 text-[10px] font-bold text-white shadow-sm shadow-orange-500/20">{productTypeLabel}</span>}
        </div>
        {/* لوگو: سمت چپ */}
        {brandLogoUrl && (
          <BrandLogo src={brandLogoUrl} alt={brand ?? 'Brand'} />
        )}
      </div>
      <h1 className="text-lg font-extrabold leading-8 text-[#1a2744] md:text-xl lg:text-[22px]" data-testid="product-title">{product.title}</h1>
      {product.subtitle && <p className="mt-1 text-xs font-medium text-orange-500 md:text-sm">{product.subtitle}</p>}
      {subtitleEn && <p dir="ltr" className="text-right text-sm font-medium text-slate-400">{subtitleEn}</p>}

      {/* ROW 2: Category (real) + SKU */}
      <div className="flex flex-wrap items-center gap-2">
        {category && (
          <div className="inline-flex w-fit items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-sm text-gray-600">
            <Tag className="h-3.5 w-3.5 text-orange-500" /><span>دسته:</span>
            <span className="font-medium text-slate-800">{category}</span>
          </div>
        )}
        {productSku && (
          <div className="inline-flex w-fit items-center gap-1 rounded-md border border-gray-200 px-2.5 py-1 text-sm text-gray-600">
            <span>شناسه محصول:</span>
            <code dir="ltr" className="font-mono text-sm text-slate-700">{productSku}</code>
          </div>
        )}
      </div>

      {/* ROW 3: Rating + Stock */}
      <div className="flex flex-wrap items-center gap-2">
        {rating && (
          <div className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1">
            <div className="relative inline-flex" dir="ltr">
              <div className="flex">{[1, 2, 3, 4, 5].map(i => <Star key={i} className="h-3.5 w-3.5 fill-slate-200 text-slate-200" />)}</div>
              <div className="absolute inset-0 flex overflow-hidden" style={{ width: `${(rating / 5) * 100}%` }}>
                {[1, 2, 3, 4, 5].map(i => <Star key={i} className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />)}
              </div>
            </div>
            <span className="mr-0.5 text-xs font-bold text-amber-700">{toPersianDigits(rating)}</span>
            {reviewCount && <span className="text-[11px] text-amber-600/70">({toPersianDigits(reviewCount)} نظر)</span>}
          </div>
        )}
        <span className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold ${isInStock ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>
          <span className="relative flex h-2 w-2">
            {isInStock && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${isInStock ? 'bg-emerald-500' : 'bg-rose-500'}`} />
          </span>
          {isInStock ? 'موجود در انبار' : 'ناموجود'}
        </span>
      </div>

      {/* ROW 4: Short description (or full description as fallback) */}
      <p className="text-xs leading-5 text-slate-500">{shortDescription || product.description || ''}</p>

      {/* ROW 5: Highlights grid */}
      {highlights && highlights.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {highlights.map((feat, idx) => {
            const Icon = ICON_OPTIONS[feat.icon] ?? Layers
            return (
              <li key={idx} className="flex items-center gap-2 rounded-lg bg-slate-50/70 px-3 py-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-50 text-[#f47b20]">
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
                <span className="text-[11px] leading-5 text-slate-700">{feat.label}</span>
              </li>
            )
          })}
        </ul>
      )}

      {/* Fallback: old features */}
      {highlights === undefined && features && features.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {features.map((feat) => {
            const Icon = FEATURE_ICON_MAP[feat.icon] ?? Layers
            return (
              <li key={feat.label} className="flex items-center gap-2 rounded-lg bg-slate-50/70 px-3 py-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-50 text-[#f47b20]">
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
                <span className="text-[11px] leading-5 text-slate-700">{feat.label}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const ProductInfo = ({ product }: ProductInfoProps) => {
  if (USE_REFERENCE_FIXTURE) return <ReferenceProductInfo />
  return <RealProductInfo product={product} />
}

export default ProductInfo