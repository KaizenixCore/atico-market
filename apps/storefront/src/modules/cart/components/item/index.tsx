"use client"

import { Text } from "@modules/common/components/ui"
import { updateLineItem, deleteLineItem } from "@lib/data/cart"
import { HttpTypes } from "@medusajs/types"
import ErrorMessage from "@modules/checkout/components/error-message"
import LineItemOptions from "@modules/common/components/line-item-options"
import LineItemPrice from "@modules/common/components/line-item-price"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import Spinner from "@modules/common/icons/spinner"
import Plus from "@modules/common/icons/plus"
import Minus from "@modules/common/icons/minus"
import Trash from "@modules/common/icons/trash"
import Thumbnail from "@modules/products/components/thumbnail"
import { toPersianDigits } from "@lib/util/fa-num"
import { useState } from "react"
import { convertToLocale } from "@lib/util/money"

type ItemProps = {
  item: HttpTypes.StoreCartLineItem
  type?: "full" | "preview"
  currencyCode: string
}

const Item = ({ item, type = "full", currencyCode }: ItemProps) => {
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const changeQuantity = async (quantity: number) => {
    setError(null)
    setUpdating(true)

    try {
      await updateLineItem({
        lineId: item.id,
        quantity,
      })
      window.dispatchEvent(new CustomEvent("cart-updated"))
    } catch (err: any) {
      setError(err.message)
    } finally {
      setUpdating(false)
    }
  }

  const handleDelete = async () => {
    try {
      await deleteLineItem(item.id)
      window.dispatchEvent(new CustomEvent("cart-updated"))
    } catch (err: any) {
      setError(err.message)
    }
  }

  const maxQtyFromInventory = 10
  const maxQuantity = item.variant?.manage_inventory ? 10 : maxQtyFromInventory

  const unitPrice = item.total && item.quantity ? item.total / item.quantity : 0
  const totalPrice = item.total ?? 0

  // ─── Preview Mode (compact row for dropdown cart + checkout summary) ───
  if (type === "preview") {
    return (
      <tr className="border-b border-slate-100 last:border-b-0" data-testid="product-row">
        <td className="p-3 w-[64px] align-top sm:w-[72px]">
          <LocalizedClientLink
            href={`/products/${item.product_handle}`}
            className="block"
          >
            <Thumbnail
              thumbnail={item.thumbnail}
              images={item.variant?.product?.images}
              size="square"
              className="!w-[56px] !h-[56px] rounded-lg object-cover sm:!w-[64px] sm:!h-[64px] sm:rounded-xl"
            />
          </LocalizedClientLink>
        </td>

        <td className="p-3 pr-0 align-top overflow-hidden">
          <div className="flex flex-col gap-2">
            {/* Title + variant */}
            <div className="min-w-0">
              <LocalizedClientLink href={`/products/${item.product_handle}`}>
                <Text className="text-[13px] font-semibold text-slate-800 line-clamp-2 break-words sm:text-sm" data-testid="product-title">
                  {item.product_title}
                </Text>
              </LocalizedClientLink>
              <LineItemOptions variant={item.variant} data-testid="product-variant" />
            </div>

            {/* Price + controls row */}
            <div className="flex items-center justify-between gap-2 flex-nowrap">
              <LineItemPrice
                item={item}
                style="tight"
                currencyCode={currencyCode}
              />

              <div className="flex items-center gap-1 shrink-0" dir="ltr">
                <button
                  onClick={() => {
                    if (item.quantity <= 1) {
                      handleDelete()
                    } else {
                      changeQuantity(item.quantity - 1)
                    }
                  }}
                  disabled={updating}
                  className="min-w-9 min-h-9 grid place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
                  data-testid="decrease-qty-button"
                >
                  {updating ? <Spinner size="14" /> : <Minus size="14" />}
                </button>
                <span className="w-8 text-center tabular-nums text-xs font-bold text-slate-700 select-none">
                  {toPersianDigits(item.quantity)}
                </span>
                <button
                  onClick={() => changeQuantity(item.quantity + 1)}
                  disabled={updating || item.quantity >= maxQuantity}
                  className="min-w-9 min-h-9 grid place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
                  data-testid="increase-qty-button"
                >
                  {updating ? <Spinner size="14" /> : <Plus size="14" />}
                </button>
                <button
                  onClick={() => handleDelete()}
                  disabled={updating}
                  className="min-w-9 min-h-9 grid place-items-center rounded-lg border border-slate-200 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="حذف از سبد خرید"
                  data-testid="remove-item-button"
                >
                  <Trash size="14" />
                </button>
              </div>
            </div>

            {error && (
              <span className="text-[10px] text-red-500">{error}</span>
            )}
          </div>
        </td>
      </tr>
    )
  }

  // ─── Full Mode (cart page - modern card, NO table) ───
  return (
    <div
      data-testid="product-row"
      className="w-full max-w-full overflow-x-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:flex sm:flex-row sm:items-start sm:gap-4"
    >
      {/* Product Image — 64px mobile, 120px desktop */}
      <div className="shrink-0">
        <LocalizedClientLink
          href={`/products/${item.product_handle}`}
          className="block"
        >
          <Thumbnail
            thumbnail={item.thumbnail}
            images={item.variant?.product?.images}
            size="square"
            className="!w-[64px] !h-[64px] rounded-lg object-cover sm:!w-[120px] sm:!h-[120px] sm:rounded-xl"
          />
        </LocalizedClientLink>
      </div>

      {/* Content — 2-tier on mobile, flattened to single row on desktop via sm:contents */}
      <div className="mt-3 flex min-w-0 flex-1 flex-col gap-2.5 sm:mt-0 sm:contents">
        {/* Tier 1: title + variant (mobile). On desktop, becomes a flex child. */}
        <div className="min-w-0 sm:flex-1">
          <LocalizedClientLink href={`/products/${item.product_handle}`}>
            <h3
              className="min-w-0 line-clamp-2 break-words text-[13px] font-bold leading-5 text-slate-900 sm:text-base sm:font-bold sm:leading-normal"
              data-testid="product-title"
            >
              {item.product_title}
            </h3>
          </LocalizedClientLink>
          <div className="mt-0.5">
            <LineItemOptions variant={item.variant} data-testid="product-variant" />
          </div>
        </div>

        {/* Tier 2: stepper + price + delete (mobile). On desktop, flattens via sm:contents. */}
        <div className="flex items-center justify-between gap-2 flex-nowrap sm:contents">
          {/* LEFT: quantity stepper */}
          <div
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 shrink-0"
            dir="ltr"
          >
            <button
              onClick={() => {
                if (item.quantity <= 1) {
                  handleDelete()
                } else {
                  changeQuantity(item.quantity - 1)
                }
              }}
              disabled={updating}
              className="min-w-9 min-h-9 grid place-items-center text-slate-500 transition hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
              data-testid="decrease-qty-button"
            >
              {updating ? <Spinner size="16" /> : <Minus size="16" />}
            </button>

            <span className="w-8 text-center tabular-nums text-sm font-bold text-slate-800 select-none">
              {toPersianDigits(item.quantity)}
            </span>

            <button
              onClick={() => changeQuantity(item.quantity + 1)}
              disabled={updating || item.quantity >= maxQuantity}
              className="min-w-9 min-h-9 grid place-items-center text-slate-500 transition hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
              data-testid="increase-qty-button"
            >
              {updating ? <Spinner size="16" /> : <Plus size="16" />}
            </button>
          </div>

          {/* RIGHT: line price + trash */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-[13px] font-bold text-slate-900 tabular-nums sm:text-sm"
              data-testid="product-price"
            >
              {convertToLocale({ amount: totalPrice, currency_code: currencyCode })}
            </span>

            <button
              onClick={() => handleDelete()}
              disabled={updating}
              className="min-w-9 min-h-9 grid place-items-center rounded-lg border border-slate-200 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="حذف از سبد خرید"
              data-testid="product-delete-button"
            >
              <Trash size="16" />
            </button>
          </div>
        </div>

        {/* Unit price — desktop only (hidden on mobile to save space) */}
        <div className="hidden text-sm text-slate-500 sm:block">
          <span className="ml-1">قیمت واحد:</span>
          <span className="font-semibold text-slate-700" data-testid="product-unit-price">
            {convertToLocale({ amount: unitPrice, currency_code: currencyCode })}
          </span>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2">
          <span className="text-xs text-red-600" data-testid="product-error-message">
            {error}
          </span>
        </div>
      )}
    </div>
  )
}

export default Item