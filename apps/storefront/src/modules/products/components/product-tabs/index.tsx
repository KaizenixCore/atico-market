"use client"

import { Check, Info, Star, FileText, Settings, MessageSquare, ChevronDown, HelpCircle } from "lucide-react"
import { toPersianDigits } from "@lib/util/fa-num"
import { HttpTypes } from "@medusajs/types"
import type { SpecDisplayGroup } from "@lib/util/spec-display"
import { ContentBlocks } from "@modules/pages/components/ContentBlocks"
import {
  ProductReactContent,
  hasProductReactBody,
  productReactScope,
  buildProductReactProductProp,
} from "@modules/products/components/react-content"
import { PRODUCT_DESCRIPTION_ALLOWLIST } from "@atico/content-core"
import type { ProductReactField } from "@atico/content-core"
import type { CmsPageBlock } from "@lib/data/pages"
import { useState } from "react"
import {
  USE_REFERENCE_FIXTURE,
  REFERENCE_PRODUCT,
} from "@modules/products/data/pdp-reference-fixture"

type ProductTabsProps = {
  product: HttpTypes.StoreProduct
  specGroups?: SpecDisplayGroup[]
  /** G36-D — needed by the admin-authored «کد» body's block component prop. */
  countryCode?: string
}

type TabValue = "description" | "specs" | "reviews" | "faq"

/** ── Reference tabs (fixture) ── */
function ReferenceTabs() {
  const data = REFERENCE_PRODUCT
  const [active, setActive] = useState<TabValue>("description")
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  const tabs: { value: TabValue; label: string }[] = [
    { value: "description", label: "توضیحات محصول" },
    { value: "specs", label: "مشخصات فنی" },
    { value: "reviews", label: `نظرات (${toPersianDigits(data.reviewCount)})` },
    { value: "faq", label: "سوالات متداول" },
  ]

  return (
    <div className="w-full" dir="rtl">
      {/* Tab list — Clean Underline Style */}
      <div
        role="tablist"
        className="flex gap-8 overflow-x-auto border-b border-slate-200 pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const isActive = active === tab.value
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActive(tab.value)}
              className={[
                "relative pb-3 text-xs font-bold transition-all duration-200 md:text-sm",
                "focus-visible:outline-none",
                isActive
                  ? "text-[#f47b20]"
                  : "text-slate-400 hover:text-slate-600",
              ].join(" ")}
            >
              {tab.label}
              {isActive && (
                <span className="absolute bottom-0 left-0 h-0.5 w-full bg-[#f47b20]" />
              )}
            </button>
          )
        })}
      </div>

      {/* Description */}
      {active === "description" && (
        <div className="pdp-tab-content-enter py-6 md:py-8" role="tabpanel">
          <p className="text-sm leading-7 text-slate-600 md:text-base">
            {data.description}
          </p>
        </div>
      )}

      {/* Specs */}
      {active === "specs" && (
        <div className="pdp-tab-content-enter py-4 md:py-5" role="tabpanel">
          <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50/30">
            {data.specs.map((spec, i) => (
              <div
                key={spec.label}
                className={[
                  "pdp-feature-item grid grid-cols-2 px-3 py-2 text-xs",
                  i < data.specs.length - 1
                    ? "border-b border-slate-100"
                    : "",
                  i % 2 === 0 ? "bg-slate-50/40" : "bg-white",
                ].join(" ")}
              >
                <span className="text-slate-500">{spec.label}</span>
                <span className="text-left font-bold text-slate-800">
                  {spec.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reviews — empty state */}
      {active === "reviews" && (
        <div
          className="pdp-tab-content-enter flex flex-col items-center justify-center py-8 text-center md:py-10"
          role="tabpanel"
        >
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-orange-50/60">
            <Star className="h-6 w-6 fill-[#f47b20]/20 text-[#f47b20]/40" />
          </div>
          <p className="text-xs font-bold text-slate-500">
            هنوز نظری ثبت نشده است.
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            اولین نفری باشید که نظر می‌دهد.
          </p>
        </div>
      )}

      {/* FAQ — accordion */}
      {active === "faq" && (
        <div className="pdp-tab-content-enter space-y-2 py-4 md:py-5" role="tabpanel">
          {data.faq.map((item, i) => {
            const isOpen = openFaq === i
            return (
              <div
                key={i}
                className={[
                  "overflow-hidden rounded-xl border transition-all duration-200",
                  isOpen
                    ? "border-[#f47b20]/30 bg-orange-50/30"
                    : "border-slate-200 bg-white hover:border-slate-300",
                ].join(" ")}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-right"
                  aria-expanded={isOpen}
                >
                  <span className={[
                    "text-xs font-bold md:text-[13px]",
                    isOpen ? "text-[#f47b20]" : "text-slate-700",
                  ].join(" ")}>
                    {item.question}
                  </span>
                  <ChevronDown
                    className={[
                      "h-4 w-4 shrink-0 transition-transform duration-200",
                      isOpen ? "rotate-180 text-[#f47b20]" : "text-slate-400",
                    ].join(" ")}
                  />
                </button>
                <div
                  className={[
                    "grid transition-all duration-200",
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  ].join(" ")}
                >
                  <div className="overflow-hidden">
                    <p className="px-3.5 pb-3 text-[11px] leading-6 text-slate-600 md:text-xs">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** ── Real data tabs (reference UI style) ── */
function RealTabs({ product, specGroups, countryCode }: { product: HttpTypes.StoreProduct; specGroups?: SpecDisplayGroup[]; countryCode?: string }) {
  const [active, setActive] = useState<TabValue>("description")
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  const metadata = product.metadata as Record<string, unknown> | undefined

  // Helper to parse metadata: already object or JSON string
  function parseMeta<T>(val: unknown): T | undefined {
    if (val === undefined || val === null) return undefined
    if (Array.isArray(val) || typeof val === 'object') return val as T
    if (typeof val === 'string') { try { return JSON.parse(val) as T } catch { return undefined } }
    return undefined
  }

  // Parse specs from metadata if available (flat format)
  const specs = parseMeta<{ label: string; value: string }[]>(metadata?.specs)

  // Parse specifications from metadata if available (grouped format from admin form)
  const specifications = parseMeta<{ group: string; specs: { label: string; value: string }[] }[]>(metadata?.specifications)

  // Use specifications (grouped) if available, otherwise fall back to specs (flat)
  const displaySpecs = specifications || (specs ? [{ group: "مشخصات کلی", specs }] : undefined)

  // مشخصات ساختاریافته (جدید) اگر موجود باشد مقدم است؛ legacy به همان شکل بینالملل تبدیل میشود
  const hasNewSpecs = !!(specGroups && specGroups.length > 0)
  const specSource: SpecDisplayGroup[] = hasNewSpecs
    ? specGroups!
    : (displaySpecs || []).map((g) => ({
        key: g.group || "مشخصات کلی",
        title: g.group || "مشخصات کلی",
        rows: (g.specs || []).map((s) => ({ key: s.label || s.value, label: s.label, value: s.value })),
      }))
  const specsVisible = hasNewSpecs || !!displaySpecs

  // Parse faq from metadata if available
  const faq = parseMeta<{ question: string; answer: string }[]>(metadata?.faq)

  // Parse features from metadata if available (for description checklist).
  // G36-A (documented): `metadata.highlights` is the ADMIN's single source of
  // truth; the legacy `metadata.features` reader is kept first for backward
  // compat and `highlights` is used as the fallback so admin-authored rows
  // actually render here.
  const features =
    parseMeta<{ icon: string; label: string }[]>(metadata?.features) ??
    parseMeta<{ icon: string; label: string }[]>(metadata?.highlights)

  // G36-B — structured description blocks take precedence; the legacy
  // plain-text description stays the fallback (old products render the same).
  const descriptionBlocks = parseMeta<CmsPageBlock[]>(metadata?.description_blocks)
  const hasDescriptionBlocks =
    Array.isArray(descriptionBlocks) && descriptionBlocks.length > 0

  // G36-D — the admin-authored «کد (React TSX)» body sits at the TOP of the
  // chain: code → blocks → legacy text. The three existing rings are untouched;
  // the backend guarantees one mode at a time (so this can never double-render).
  const descriptionReact = parseMeta<ProductReactField>(metadata?.description_react)
  const hasDescriptionReact = hasProductReactBody(descriptionReact)
  // G36-E — «کل سکشن»: the code owns the WHOLE description tab (including the
  // side spec grid); the storefront keeps only the tab panel. «فقط محتوا»
  // (default) → today. The safe `product` prop is passed in BOTH scopes so the
  // code can build a specs grid / features list with its own design.
  const descriptionSection =
    hasDescriptionReact && productReactScope(descriptionReact) === "section"
  const reactProductProp = buildProductReactProductProp(product)

  // Parse reviewCount from metadata if available
  const reviewCount = metadata?.review_count ? parseInt(String(metadata.review_count), 10) : undefined

  // Build tabs dynamically based on available data
  const tabs: { value: TabValue; label: string; icon: typeof FileText }[] = [
    { value: "description", label: "توضیحات محصول", icon: FileText },
    ...(specsVisible ? [{ value: "specs" as const, label: "مشخصات فنی", icon: Settings as typeof FileText }] : []),
    { value: "reviews", label: reviewCount ? `نظرات (${toPersianDigits(reviewCount)})` : "نظرات کاربران", icon: MessageSquare },
    ...(faq ? [{ value: "faq" as const, label: "سوالات متداول", icon: HelpCircle as typeof FileText }] : []),
  ]

  return (
    <div className="w-full" dir="rtl">
      {/* Tab list — modern pill style */}
      <div
        role="tablist"
        className="flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-px [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const isActive = active === tab.value
          const Icon = tab.icon
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActive(tab.value)}
              className={[
                "relative flex shrink-0 items-center gap-1.5 rounded-t-lg px-3.5 py-2.5 text-xs font-bold transition-all duration-200 md:text-sm",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47b20]/40",
                isActive
                  ? "bg-orange-50/60 text-[#f47b20]"
                  : "text-slate-400 hover:bg-slate-50/60 hover:text-slate-600",
              ].join(" ")}
            >
              <Icon className={[
                "h-3.5 w-3.5 transition-transform duration-200",
                isActive ? "scale-110" : "",
              ].join(" ")} />
              {tab.label}
              <span
                className={[
                  "pdp-tab-indicator absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#f47b20] origin-center",
                  isActive ? "scale-x-100" : "scale-x-0",
                ].join(" ")}
              />
            </button>
          )
        })}
      </div>

      {/* Description */}
      {active === "description" && (
        <div className="py-4 md:py-5" role="tabpanel">
          {descriptionSection && descriptionReact ? (
            /* G36-E «کل سکشن» — code owns the WHOLE description tab */
            <ProductReactContent
              field={descriptionReact}
              blockId="product-description-react"
              countryCode={countryCode}
              section="description"
              scope="section"
              product={reactProductProp}
            />
          ) : (
          <div className="grid gap-4 md:grid-cols-2 md:gap-5">
            {/* Right — description + checklist */}
            <div>
              {hasDescriptionReact && descriptionReact ? (
                <ProductReactContent
                  field={descriptionReact}
                  blockId="product-description-react"
                  countryCode={countryCode}
                  section="description"
                  product={reactProductProp}
                />
              ) : hasDescriptionBlocks ? (
                <ContentBlocks
                  variant="description"
                  allow={PRODUCT_DESCRIPTION_ALLOWLIST}
                  blocks={descriptionBlocks}
                />
              ) : product.description ? (
                <p className="whitespace-pre-line text-xs leading-7 text-slate-600 md:text-[13px]">
                  {product.description}
                </p>
              ) : (
                <p className="text-xs text-slate-400">توضیحاتی ثبت نشده است.</p>
              )}
              {features && features.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {features.map((feat) => (
                    <li key={feat.label} className="flex items-center gap-2 rounded-lg px-1.5 py-1 transition hover:bg-emerald-50/40">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <span className="text-xs leading-5 text-slate-700 md:text-[13px]">
                        {feat.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {/* Left — spec mini-table (if specs exist) */}
            {specSource[0] && specSource[0].rows.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50/30">
                <div className="border-b border-slate-100 bg-slate-50/60 px-3 py-2">
                  <p className="text-[11px] font-bold text-slate-700">{specSource[0].title || "مشخصات کلی"}</p>
                </div>
                {specSource[0].rows.slice(0, 6).map((spec, i) => (
                  <div
                    key={spec.key}
                    className={[
                      "flex items-center justify-between gap-2 px-3 py-2 text-xs",
                      i < specSource[0].rows.slice(0, 6).length - 1 ? "border-b border-slate-100" : "",
                    ].join(" ")}
                  >
                    <span className="text-slate-500">{spec.label}</span>
                    <span className="font-bold text-slate-800">{spec.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* Specs (full table) */}
      {active === "specs" && specsVisible && (
        <div className="py-4 md:py-5" role="tabpanel">
          {specSource.map((group) => (
            <div key={group.key} className="mb-4">
              <div className="border-b border-slate-100 bg-slate-50/60 px-3 py-2 rounded-t-xl">
                <p className="text-[11px] font-bold text-slate-700">{group.title || "مشخصات کلی"}</p>
              </div>
              <div className="overflow-hidden rounded-b-xl border border-t-0 border-slate-100 bg-slate-50/30">
                {group.rows.map((spec, i) => (
                  <div
                    key={spec.key}
                    className={[
                      "grid grid-cols-2 px-3 py-2 text-xs",
                      i < group.rows.length - 1 ? "border-b border-slate-100" : "",
                      i % 2 === 0 ? "bg-slate-50/40" : "bg-white",
                    ].join(" ")}
                  >
                    <span className="text-slate-500">{spec.label}</span>
                    <span className="text-left font-bold text-slate-800">
                      {spec.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reviews — empty state */}
      {active === "reviews" && (
        <div
          className="flex flex-col items-center justify-center py-8 text-center md:py-10"
          role="tabpanel"
        >
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-orange-50/60">
            <Star className="h-6 w-6 fill-[#f47b20]/20 text-[#f47b20]/40" />
          </div>
          <p className="text-xs font-bold text-slate-500">هنوز نظری ثبت نشده است.</p>
          <p className="mt-1 text-[11px] text-slate-400">
            اولین نفری باشید که نظر می‌دهد.
          </p>
        </div>
      )}

      {/* FAQ — accordion */}
      {active === "faq" && faq && (
        <div className="space-y-2 py-4 md:py-5" role="tabpanel">
          {faq.map((item, i) => {
            const isOpen = openFaq === i
            return (
              <div
                key={i}
                className={[
                  "overflow-hidden rounded-xl border transition-all duration-200",
                  isOpen
                    ? "border-[#f47b20]/30 bg-orange-50/30"
                    : "border-slate-200 bg-white hover:border-slate-300",
                ].join(" ")}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-right"
                  aria-expanded={isOpen}
                >
                  <span className={[
                    "text-xs font-bold md:text-[13px]",
                    isOpen ? "text-[#f47b20]" : "text-slate-700",
                  ].join(" ")}>
                    {item.question}
                  </span>
                  <ChevronDown
                    className={[
                      "h-4 w-4 shrink-0 transition-transform duration-200",
                      isOpen ? "rotate-180 text-[#f47b20]" : "text-slate-400",
                    ].join(" ")}
                  />
                </button>
                <div
                  className={[
                    "grid transition-all duration-200",
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  ].join(" ")}
                >
                  <div className="overflow-hidden">
                    <p className="px-3.5 pb-3 text-[11px] leading-6 text-slate-600 md:text-xs">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

const ProductTabs = ({ product, specGroups, countryCode }: ProductTabsProps) => {
  if (USE_REFERENCE_FIXTURE) return <ReferenceTabs />
  return <RealTabs product={product} specGroups={specGroups} countryCode={countryCode} />
}

export default ProductTabs