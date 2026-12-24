"use client"

import { ShieldCheck, Award, Truck } from "lucide-react"
import { ContentBlocks } from "@modules/pages/components/ContentBlocks"
import {
  ProductReactContent,
  hasProductReactBody,
  productReactScope,
  buildProductReactProductProp,
} from "@modules/products/components/react-content"
import { PRODUCT_WARRANTY_ALLOWLIST } from "@atico/content-core"
import type { ProductReactField } from "@atico/content-core"
import type { CmsPageBlock } from "@lib/data/pages"

/**
 * G36-C — the warranty card body with an explicit precedence chain:
 *   1. metadata.warranty_react    (admin-authored TSX, G36-D → HIGHEST)
 *   2. metadata.warranty_blocks   (structured, valid + non-empty) → compact blocks
 *   3. metadata.warranty_text     (legacy plain string)           → legacy <p>
 *   4. the historical hardcoded sentence                           → byte-identical
 * The card shell and the three trust badges below stay untouched.
 *
 * SECURITY (read before reusing — writes to the source of this card):
 * «بخش «کد (React TSX)» فیلدهای توضیحات و گارانتی محصول فقط برای استفادهٔ
 * ادمین مورد اعتماد است. کد کامپایل‌شده در صفحهٔ محصول، در مرورگر بازدیدکننده
 * و با دسترسی کامل به صفحه اجرا می‌شود (بدون iframe/sandbox). کد تولیدی باید
 * همیشه توسط ادمین قبل از ذخیره بررسی و تأیید شود.» The code slot is confined
 * to the card by a hardcoded, non-authorable frame (`contain: layout paint` +
 * fixed max-height + internal scroll + a 100%-width descendant cap), so even
 * authored `position:fixed` / oversized / negative-margin content can never
 * escape the card — it is clipped or scrolled inside it.
 */
function parseBlocks(value: unknown): CmsPageBlock[] | undefined {
  if (Array.isArray(value)) return value as CmsPageBlock[]
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown
      return Array.isArray(parsed) ? (parsed as CmsPageBlock[]) : undefined
    } catch {
      return undefined
    }
  }
  return undefined
}

const fallbackWarrantyBody = (
  <p className="text-xs leading-6 text-gray-500">
    این محصول با ضمانت ۱۰۰٪ اصالت و ۱۸ ماه گارانتی شرکتی عرضه می‌شود.
    با ارسال سریع و رایگان به سراسر ایران، کیفیت را با خیالی آسوده
    درب منزل تحویل بگیرید!
  </p>
)

/** `metadata` matches HttpTypes.StoreProduct (nullable) so a real product passes through untouched. */
type WarrantyProduct = { metadata?: Record<string, unknown> | null }

/** G41 — true when the product carries ADMIN-AUTHORED warranty content
 *  (react body / non-empty blocks / non-empty text). The new warranty version
 *  («خرید مطمئن از آتیکو») already carries the trust message, so when this is
 *  true the purchase card drops its trust band; when it is false the purchase
 *  card renders the band as a fallback so the message is never lost. */
export function hasAuthoredWarranty(product?: WarrantyProduct | null): boolean {
  const metadata = (product?.metadata || undefined) as
    | Record<string, unknown>
    | undefined
  if (!metadata) return false
  if (
    hasProductReactBody(
      (metadata.warranty_react || undefined) as ProductReactField | undefined
    )
  )
    return true
  const blocks = parseBlocks(metadata.warranty_blocks)
  if (blocks && blocks.length > 0) return true
  return (
    typeof metadata.warranty_text === "string" &&
    metadata.warranty_text.trim().length > 0
  )
}

function WarrantyCardBody({ product, countryCode }: { product?: WarrantyProduct | null; countryCode?: string }) {
  const metadata = (product?.metadata || undefined) as Record<string, unknown> | undefined
  const blocks = metadata ? parseBlocks(metadata.warranty_blocks) : undefined
  const warrantyReact = (metadata?.warranty_react || undefined) as ProductReactField | undefined
  const warrantyText =
    metadata && typeof metadata.warranty_text === "string"
      ? metadata.warranty_text.trim()
      : ""

  // G36-D — the admin-authored «کد» body wins the chain (code → blocks → text →
  // hardcoded); the backend guarantees one mode at a time, so this can never
  // double-render with the blocks below.
  if (hasProductReactBody(warrantyReact)) {
    return (
      <ProductReactContent
        field={warrantyReact}
        blockId="product-warranty-react"
        countryCode={countryCode}
        section="warranty"
        product={buildProductReactProductProp(product)}
      />
    )
  }
  if (blocks && blocks.length > 0) {
    return (
      <ContentBlocks
        variant="compact"
        allow={PRODUCT_WARRANTY_ALLOWLIST}
        blocks={blocks}
      />
    )
  }
  if (warrantyText) {
    return (
      <p className="text-xs leading-6 text-gray-500 whitespace-pre-line break-words">
        {warrantyText}
      </p>
    )
  }
  return fallbackWarrantyBody
}

/** G40 — shell-less warranty body for rendering INSIDE the purchase card.
 *  section scope → the admin TSX as-is (security frame from react-content,
 *  no card shell around it); otherwise the legacy body (title + text/blocks)
 *  WITHOUT the three-badge row — the purchase card's trust band directly below
 *  covers the same signals. Never h-full/flex-1: height = its own content. */
export const WarrantyInline = ({
  product,
  countryCode,
}: {
  product?: WarrantyProduct | null
  countryCode?: string
}) => {
  const metadata = (product?.metadata || undefined) as Record<string, unknown> | undefined
  const warrantyReact = (metadata?.warranty_react || undefined) as ProductReactField | undefined
  const sectionMode =
    hasProductReactBody(warrantyReact) && productReactScope(warrantyReact) === "section"

  if (sectionMode) {
    return (
      <ProductReactContent
        field={warrantyReact}
        blockId="product-warranty-react"
        countryCode={countryCode}
        section="warranty"
        product={buildProductReactProductProp(product)}
      />
    )
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-[#f47b20]" />
        <h3 className="text-sm font-bold text-gray-800">تعهد آتیکو مارکت</h3>
      </div>
      <span className="text-xs font-medium text-[#f47b20]">ضمانت اصالت</span>
      <WarrantyCardBody product={product} countryCode={countryCode} />
    </div>
  )
}

export const CommitmentCard = ({ product, countryCode }: { product?: WarrantyProduct | null; countryCode?: string }) => {
  const metadata = (product?.metadata || undefined) as Record<string, unknown> | undefined
  const warrantyReact = (metadata?.warranty_react || undefined) as ProductReactField | undefined
  // G36-E — «کل سکشن»: the code owns the WHOLE card (title + badges); the
  // storefront keeps ONLY the outer frame. «فقط محتوا» (default) → today.
  const sectionMode =
    hasProductReactBody(warrantyReact) && productReactScope(warrantyReact) === "section"

  if (sectionMode) {
    // G36-J — equal natural height with the purchase card, NO scroll, NO lock:
    // the card is `h-full flex flex-col` inside the `items-stretch` row so both
    // columns are always EXACTLY the same height; the code sits at the top
    // (justify-start). Long code just makes both columns grow (accepted). Only
    // the security containment lives on (see ProductReactContent).
    return (
      <div className="flex h-full min-h-0 flex-col rounded-2xl border border-gray-100 bg-white p-3 md:p-3.5 shadow-sm">
        <ProductReactContent
          field={warrantyReact}
          blockId="product-warranty-react"
          countryCode={countryCode}
          section="warranty"
          product={buildProductReactProductProp(product)}
        />
      </div>
    )
  }

  return (
    <div className="h-full min-h-0 flex flex-col justify-between rounded-2xl border border-gray-100 bg-white p-3 md:p-3.5 shadow-sm">
      {/* بخش بالا: عنوان + متن توضیح */}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#f47b20]" />
          <h3 className="text-sm font-bold text-gray-800">تعهد آتیکو مارکت</h3>
        </div>
        <span className="text-xs font-medium text-[#f47b20]">ضمانت اصالت</span>
        <WarrantyCardBody product={product} countryCode={countryCode} />
      </div>

      {/* بخش پایین: ردیف بج‌ها */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="flex flex-col items-center gap-1 rounded-lg bg-gray-50 py-1.5">
          <ShieldCheck className="h-4 w-4 text-gray-500" />
          <span className="text-[11px] text-gray-600">ضمانت اصالت کالا</span>
        </div>
        <div className="flex flex-col items-center gap-1 rounded-lg bg-gray-50 py-1.5">
          <Award className="h-4 w-4 text-gray-500" />
          <span className="text-[11px] text-gray-600">گارانتی معتبر</span>
        </div>
        <div className="flex flex-col items-center gap-1 rounded-lg bg-gray-50 py-1.5">
          <Truck className="h-4 w-4 text-gray-500" />
          <span className="text-[11px] text-gray-600">ارسال سریع و رایگان</span>
        </div>
      </div>
    </div>
  )
}