import { Dialog, Transition } from "@headlessui/react"
import { Button, clx } from "@modules/common/components/ui"
import React, { Fragment, useMemo } from "react"

import useToggleState from "@lib/hooks/use-toggle-state"
import ChevronDown from "@modules/common/icons/chevron-down"
import X from "@modules/common/icons/x"

import { getProductPrice } from "@lib/util/get-product-price"
import OptionSelect from "./option-select"
import { HttpTypes } from "@medusajs/types"
import { isSimpleProduct } from "@lib/util/product"

/* ---------- tiny inline spinner ---------- */
function Spinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  )
}

type MobileActionsProps = {
  product: HttpTypes.StoreProduct
  variant?: HttpTypes.StoreProductVariant
  options: Record<string, string | undefined>
  updateOptions: (title: string, value: string) => void
  inStock?: boolean
  handleAddToCart: () => void
  isAdding?: boolean
  show: boolean
  optionsDisabled: boolean
}

const MobileActions: React.FC<MobileActionsProps> = ({
  product,
  variant,
  options,
  updateOptions,
  inStock,
  handleAddToCart,
  isAdding,
  show,
  optionsDisabled,
}) => {
  const { state, open, close } = useToggleState()

  const price = getProductPrice({
    product: product,
    variantId: variant?.id,
  })

  const selectedPrice = useMemo(() => {
    if (!price) {
      return null
    }
    const { variantPrice, cheapestPrice } = price

    return variantPrice || cheapestPrice || null
  }, [price])

  const isSimple = isSimpleProduct(product)

  return (
    <>
      {/* Fixed bottom bar */}
      <div
        data-atico-pdp-bar
        className={clx(
          "lg:hidden fixed inset-x-0 z-40 rounded-t-2xl shadow-[0_-4px_16px_rgba(0,0,0,0.08)]",
          "bottom-[calc(var(--mobile-bottombar-h)+var(--mobile-fab-overhang)+var(--pdp-bar-gap)+env(safe-area-inset-bottom,0px))]",
          "md:bottom-[var(--pdp-bar-gap)]",
          {
            "pointer-events-none": !show,
          }
        )}
      >
        <Transition
          as={Fragment}
          show={show}
          enter="ease-in-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-300"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div
            className="bg-white flex flex-col gap-y-3 justify-center items-center p-4 h-full w-full border-t border-gray-200 shadow-[0_-6px_24px_rgba(15,23,42,.06)]"
            dir="rtl"
            data-testid="mobile-actions"
          >
            <div className="flex items-center gap-x-2 text-sm">
              <span
                className="font-black text-slate-900 truncate max-w-[160px]"
                data-testid="mobile-title"
              >
                {product.title}
              </span>
              <span className="text-slate-300">—</span>
              {selectedPrice ? (
                <div className="flex items-end gap-x-2 text-slate-700">
                  {selectedPrice.price_type === "sale" && (
                    <span className="line-through text-[10px] font-bold text-slate-400">
                      {selectedPrice.original_price}
                    </span>
                  )}
                  <span
                    className={clx(
                      "text-sm font-black",
                      selectedPrice.price_type === "sale"
                        ? "text-orange-500"
                        : "text-slate-900"
                    )}
                  >
                    {selectedPrice.calculated_price}
                  </span>
                </div>
              ) : null}
            </div>

            <div
              className={clx("grid grid-cols-2 w-full gap-x-3", {
                "!grid-cols-1": isSimple,
              })}
              dir="rtl"
            >
              {!isSimple && (
                <Button
                  onClick={open}
                  variant="secondary"
                  className="w-full rounded-xl text-xs font-black h-11"
                  data-testid="mobile-actions-button"
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="truncate">
                      {variant
                        ? Object.values(options).join(" / ")
                        : "انتخاب گزینه"}
                    </span>
                    <ChevronDown />
                  </div>
                </Button>
              )}

              <Button
                onClick={handleAddToCart}
                disabled={!inStock || !variant || isAdding}
                className={[
                  "w-full rounded-xl text-xs font-black h-11 transition-all",
                  !inStock || !variant
                    ? "bg-slate-200 text-slate-400 shadow-none"
                    : "bg-[#ef4056] text-white shadow-[0_6px_16px_rgba(239,64,86,.28)] hover:bg-orange-500",
                ].join(" ")}
                data-testid="mobile-cart-button"
              >
                {isAdding ? (
                  <span className="flex items-center gap-1.5">
                    <Spinner />
                    در حال افزودن...
                  </span>
                ) : !variant ? (
                  "انتخاب کنید"
                ) : !inStock ? (
                  "ناموجود"
                ) : (
                  "افزودن به سبد خرید"
                )}
              </Button>
            </div>
          </div>
        </Transition>
      </div>

      {/* Options sheet modal */}
      <Transition appear show={state} as={Fragment}>
        <Dialog as="div" className="relative z-[75]" onClose={close}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-gray-700 bg-opacity-75 backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed bottom-0 inset-x-0">
            <div className="flex min-h-full h-full items-center justify-center text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0"
                enterTo="opacity-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100"
                leaveTo="opacity-0"
              >
                <Dialog.Panel
                  className="w-full h-full transform overflow-hidden text-left flex flex-col gap-y-3"
                  data-testid="mobile-actions-modal"
                >
                  <div className="w-full flex justify-end pr-6">
                    <button
                      onClick={close}
                      className="bg-white w-12 h-12 rounded-full text-ui-fg-base flex justify-center items-center"
                      data-testid="close-modal-button"
                    >
                      <X />
                    </button>
                  </div>
                  <div className="bg-white px-6 py-12" dir="rtl">
                    {(product.variants?.length ?? 0) > 1 && (
                      <div className="flex flex-col gap-y-6">
                        {(product.options || []).map((option) => {
                          return (
                            <div key={option.id}>
                              <OptionSelect
                                option={option}
                                current={options[option.id]}
                                updateOption={updateOptions}
                                title={option.title ?? ""}
                                disabled={optionsDisabled}
                              />
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </>
  )
}

export default MobileActions