"use client"
import { setShippingMethod } from "@lib/data/cart"
import { calculatePriceForShippingOption } from "@lib/data/fulfillment"
import { convertToLocale } from "@lib/util/money"
import { CheckCircleSolid, Loader } from "@medusajs/icons"
import { HttpTypes } from "@medusajs/types"
import ErrorMessage from "@modules/checkout/components/error-message"
import Divider from "@modules/common/components/divider"
import { Button, clx, Heading, Text } from "@modules/common/components/ui"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"

const PICKUP_OPTION_ON = "__PICKUP_ON"
const PICKUP_OPTION_OFF = "__PICKUP_OFF"

type ShippingProps = {
  cart: HttpTypes.StoreCart
  availableShippingMethods: HttpTypes.StoreCartShippingOption[] | null
}

function formatAddress(address: HttpTypes.StoreCartAddress) {
  if (!address) return ""
  let ret = ""
  if (address.address_1) ret += ` ${address.address_1}`
  if (address.address_2) ret += `, ${address.address_2}`
  if (address.postal_code) ret += `, ${address.postal_code} ${address.city}`
  if (address.country_code) ret += `, ${address.country_code.toUpperCase()}`
  return ret
}

// Inline SVG icons for shipping methods (since @medusajs/icons doesn't have Truck/Rocket/Sparkles)
const TruckIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 17H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v9" />
    <path d="M17 17h1a1 1 0 0 0 1-1v-3.17a1 1 0 0 0-.3-.7l-2.83-2.83a1 1 0 0 0-.7-.3H15" />
    <circle cx="7.5" cy="17.5" r="2.5" />
    <circle cx="16.5" cy="17.5" r="2.5" />
  </svg>
)

const RocketIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.5 19.5c-1.5-1.5-1-3.5 0-5l4-4" />
    <path d="M14.5 4.5c1.5-1.5 3.5-1 5 0l0 0c1.5 1.5 1 3.5 0 5l-4 4" />
    <path d="M9.5 14.5c1.5 1.5 3.5 1 5 0l4-4" />
    <path d="M4.5 9.5l4-4" />
    <circle cx="11" cy="11" r="1" />
  </svg>
)

const SparklesIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3C12 3 6 8 6 13c0 3.3 2.7 6 6 6s6-2.7 6-6c0-5-6-10-6-10z" />
    <path d="M12 15a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
  </svg>
)

const StoreIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  </svg>
)

const shippingIcons: Record<string, React.ReactNode> = {
  standard: <TruckIcon className="w-6 h-6" />,
  express: <RocketIcon className="w-6 h-6" />,
  free: <SparklesIcon className="w-6 h-6" />,
}

const defaultIcon = <TruckIcon className="w-6 h-6" />

const Shipping: React.FC<ShippingProps> = ({
  cart,
  availableShippingMethods,
}) => {
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingPrices, setIsLoadingPrices] = useState(true)

  const [showPickupOptions, setShowPickupOptions] =
    useState<string>(PICKUP_OPTION_OFF)
  const [calculatedPricesMap, setCalculatedPricesMap] = useState<
    Record<string, number>
  >({})
  const [error, setError] = useState<string | null>(null)
  const [shippingMethodId, setShippingMethodId] = useState<string | null>(
    cart.shipping_methods?.at(-1)?.shipping_option_id || null
  )

  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const isOpen = searchParams.get("step") === "delivery"

  const _shippingMethods = availableShippingMethods?.filter(
    (sm) => (sm as unknown as { service_zone?: { fulfillment_set?: { type?: string } } }).service_zone?.fulfillment_set?.type !== "pickup"
  )

  const _pickupMethods = availableShippingMethods?.filter(
    (sm) => (sm as unknown as { service_zone?: { fulfillment_set?: { type?: string; location?: { address: HttpTypes.StoreCartAddress } } } }).service_zone?.fulfillment_set?.type === "pickup"
  )

  const hasPickupOptions = !!_pickupMethods?.length

  useEffect(() => {
    setIsLoadingPrices(true)

    if (_shippingMethods?.length) {
      const promises = _shippingMethods
        .filter((sm) => sm.price_type === "calculated")
        .map((sm) => calculatePriceForShippingOption(sm.id, cart.id))

      if (promises.length) {
        Promise.allSettled(promises).then((res) => {
          const pricesMap: Record<string, number> = {}
          res
            .filter((r) => r.status === "fulfilled")
            .forEach((p) => {
              if (p.value?.id) {
                pricesMap[p.value.id] = p.value.amount ?? 0
              }
            })
          setCalculatedPricesMap(pricesMap)
          setIsLoadingPrices(false)
        })
      } else {
        setIsLoadingPrices(false)
      }
    } else {
      setIsLoadingPrices(false)
    }

    if (_pickupMethods?.find((m) => m.id === shippingMethodId)) {
      setShowPickupOptions(PICKUP_OPTION_ON)
    }
  }, [availableShippingMethods])

  const handleEdit = () => {
    router.push(pathname + "?step=delivery", { scroll: false })
  }

  const handleSubmit = () => {
    router.push(pathname + "?step=payment", { scroll: false })
  }

  const handleSetShippingMethod = async (
    id: string,
    variant: "shipping" | "pickup"
  ) => {
    setError(null)

    if (variant === "pickup") {
      setShowPickupOptions(PICKUP_OPTION_ON)
    } else {
      setShowPickupOptions(PICKUP_OPTION_OFF)
    }

    let currentId: string | null = null
    setIsLoading(true)
    setShippingMethodId((prev) => {
      currentId = prev
      return id
    })

    await setShippingMethod({ cartId: cart.id, shippingMethodId: id })
      .catch((err) => {
        setShippingMethodId(currentId)
        setError(err.message)
      })
      .finally(() => {
        setIsLoading(false)
      })
  }

  useEffect(() => {
    setError(null)
  }, [isOpen])

  // Helper to get icon for option
  const getShippingIcon = (option: HttpTypes.StoreCartShippingOption) => {
    const code = (option as any)?.type?.code || ""
    return shippingIcons[code] || defaultIcon
  }

  // Helper to get description
  const getShippingDesc = (option: HttpTypes.StoreCartShippingOption) => {
    return (option as any)?.type?.description || ""
  }

  const getPrice = (option: HttpTypes.StoreCartShippingOption): number | null => {
    if (option.price_type === "flat") return option.amount ?? null
    if (calculatedPricesMap[option.id]) return calculatedPricesMap[option.id]
    return null
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-all duration-300">
      {/* Header */}
      <div className="flex flex-row items-center justify-between p-6 pb-0">
        <Heading
          level="h2"
          className={clx(
            "flex flex-row text-xl font-bold gap-x-2 items-center text-gray-900",
            {
              "opacity-50 pointer-events-none select-none":
                !isOpen && cart.shipping_methods?.length === 0,
            }
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center ml-3">
            <TruckIcon className="w-5 h-5 text-orange-600" />
          </div>
          روش ارسال
          {!isOpen && (cart.shipping_methods?.length ?? 0) > 0 && (
            <CheckCircleSolid className="text-emerald-500 w-6 h-6 mr-2" />
          )}
        </Heading>
        {!isOpen &&
          cart?.shipping_address &&
          cart?.billing_address &&
          cart?.email && (
            <Text>
              <button
                onClick={handleEdit}
                className="text-sm font-medium text-orange-600 hover:text-orange-800 transition-colors px-4 py-2 rounded-lg hover:bg-orange-50"
                data-testid="edit-delivery-button"
              >
                ویرایش
              </button>
            </Text>
          )}
      </div>

      <div className="p-6">
        {isOpen ? (
          <>
            {/* Shipping methods */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-1">
                روش ارسال را انتخاب کنید
              </h3>
              <p className="text-xs text-gray-500 mb-4">
              چگونه سفارش خود را دریافت می‌کنید؟
              </p>

              {(!_shippingMethods || _shippingMethods.length === 0) && !hasPickupOptions ? (
                <div className="text-center py-8 px-4 bg-amber-50 rounded-xl border border-amber-200">
                  <TruckIcon className="w-10 h-10 text-amber-400 mx-auto mb-3" />
                  <p className="text-sm font-medium text-amber-800 mb-1">
                    هنوز روش ارسال برای منطقه شما تعریف نشده است
                  </p>
                  <p className="text-xs text-amber-600">
                    لطفاً بعداً مراجعه کنید یا با پشتیبانی تماس بگیرید
                  </p>
                </div>
              ) : (
                <>
                  {/* Pickup option - full width */}
                  {hasPickupOptions && (
                    <div
                      onClick={() => {
                        const id = _pickupMethods.find(
                          (option) => !option.insufficient_inventory
                        )?.id
                        if (id) handleSetShippingMethod(id, "pickup")
                      }}
                      className={clx(
                        "relative flex items-center justify-between p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 mb-3",
                        showPickupOptions === PICKUP_OPTION_ON
                          ? "border-orange-500 bg-orange-50/50 shadow-sm"
                          : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm"
                      )}
                    >
                      <div className="flex items-center gap-4">
                        <div className={clx(
                          "w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors",
                          showPickupOptions === PICKUP_OPTION_ON
                            ? "border-orange-500"
                            : "border-gray-300"
                        )}>
                          {showPickupOptions === PICKUP_OPTION_ON && (
                            <div className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center">
                            <StoreIcon className="w-5 h-5 text-amber-600" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-900">
                              دریافت حضوری
                            </p>
                            <p className="text-xs text-gray-500">
                              از فروشگاه تحویل بگیرید
                            </p>
                          </div>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-gray-900 bg-gray-50 px-3 py-1 rounded-lg">
                        رایگان
                      </span>
                    </div>
                  )}

                  {/* Shipping options - Card Grid */}
                  <div className="grid grid-cols-1 small:grid-cols-2 gap-3">
                    {_shippingMethods?.map((option) => {
                      const isDisabled =
                        option.price_type === "calculated" &&
                        !isLoadingPrices &&
                        typeof calculatedPricesMap[option.id] !== "number"
                      const isSelected = option.id === shippingMethodId
                      const price = getPrice(option)
                      const shippingCode = (option as any)?.type?.code || ""

                      return (
                        <div
                          key={option.id}
                          onClick={() => {
                            if (!isDisabled && option.id) {
                              handleSetShippingMethod(option.id, "shipping")
                            }
                          }}
                          className={clx(
                            "relative flex flex-col p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 group",
                            isSelected
                              ? "border-orange-500 bg-orange-50 shadow-sm"
                              : isDisabled
                              ? "border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed"
                              : "border-gray-200 bg-white hover:border-orange-300 hover:shadow-md hover:bg-gray-50"
                          )}
                        >
                          {/* Corner checkmark when selected */}
                          {isSelected && (
                            <div className="absolute -top-2.5 -left-2.5 w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center shadow-sm z-10">
                              <CheckCircleSolid className="w-4 h-4 text-white" />
                            </div>
                          )}

                          {/* Top row: Icon + Name + Price */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <div className={clx(
                                "w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-all",
                                isSelected
                                  ? "bg-orange-100 text-orange-600"
                                  : "bg-gray-100 text-gray-500 group-hover:bg-orange-50 group-hover:text-orange-500"
                              )}>
                                {getShippingIcon(option)}
                              </div>
                              <div>
                                <p className={clx(
                                  "text-sm font-bold",
                                  isSelected ? "text-orange-700" : "text-gray-900"
                                )}>
                                  {option.name}
                                </p>
                              </div>
                            </div>

                            {/* Price */}
                            <div>
                              {option.price_type === "flat" || price !== null ? (
                                <span className={clx(
                                  "text-sm font-bold whitespace-nowrap",
                                  price === 0 
                                    ? "text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-lg text-xs"
                                    : isSelected
                                    ? "text-orange-700"
                                    : "text-gray-900"
                                )}>
                                  {price === 0 ? "رایگان" : convertToLocale({
                                    amount: price ?? option.amount ?? 0,
                                    currency_code: cart?.currency_code,
                                  })}
                                </span>
                              ) : isLoadingPrices ? (
                                <Loader className="animate-spin text-gray-400 w-4 h-4" />
                              ) : null}
                            </div>
                          </div>

                          {/* Description */}
                          <div className="mt-2 pr-14">
                            <p className="text-xs text-gray-500 leading-5">
                              {getShippingDesc(option) || shippingCode === "standard" ? "ارسال ۳ تا ۵ روز کاری" :
                               shippingCode === "express" ? "ارسال ۱ روز کاری" :
                               shippingCode === "free" ? "ارسال ۵ تا ۷ روز کاری" : ""}
                            </p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Pickup location selection */}
            {showPickupOptions === PICKUP_OPTION_ON && (
              <div className="mb-6 p-4 bg-gray-50 rounded-xl border border-gray-200">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">
                  فروشگاه نزدیک خود را انتخاب کنید
                </h3>
                <div className="space-y-2">
                  {_pickupMethods?.map((option) => (
                    <div
                      key={option.id}
                      onClick={() => {
                        if (option.id) handleSetShippingMethod(option.id, "pickup")
                      }}
                      className={clx(
                        "flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all",
                        option.id === shippingMethodId
                          ? "border-orange-500 bg-white shadow-sm"
                          : option.insufficient_inventory
                          ? "border-gray-200 bg-gray-100 opacity-50 cursor-not-allowed"
                          : "border-gray-200 bg-white hover:border-gray-300"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className={clx(
                          "w-4 h-4 rounded-full border-2 flex items-center justify-center",
                          option.id === shippingMethodId ? "border-orange-500" : "border-gray-300"
                        )}>
                          {option.id === shippingMethodId && (
                            <div className="w-2 h-2 rounded-full bg-orange-500" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{option.name}</p>
                          <p className="text-xs text-gray-500">
                            {formatAddress(
                              (option as unknown as { service_zone?: { fulfillment_set?: { location?: { address: HttpTypes.StoreCartAddress } } } }).service_zone?.fulfillment_set?.location?.address as HttpTypes.StoreCartAddress
                            )}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-gray-900">
                        {convertToLocale({ amount: option.amount!, currency_code: cart?.currency_code })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Error + Submit */}
            <div>
              <ErrorMessage
                error={error}
                data-testid="delivery-option-error-message"
              />
              <Button
                size="large"
                className="w-full mt-4 h-12 bg-gradient-to-l from-orange-600 to-orange-700 hover:from-orange-700 hover:to-orange-800 text-white font-bold rounded-xl shadow-lg shadow-orange-200 hover:shadow-xl hover:shadow-orange-300 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                onClick={handleSubmit}
                isLoading={isLoading}
                disabled={!cart.shipping_methods?.[0]}
                data-testid="submit-delivery-option-button"
              >
                ادامه به پرداخت
              </Button>
            </div>
          </>
        ) : (
          /* Closed state - show selected shipping */
          <div>
            <div className="text-sm">
              {cart && (cart.shipping_methods?.length ?? 0) > 0 && (
                <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center">
                    <TruckIcon className="w-5 h-5 text-orange-600" />
                  </div>
                  <div className="flex flex-col">
                    <p className="text-sm font-semibold text-gray-900">
                      {cart.shipping_methods!.at(-1)!.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      هزینه ارسال:{' '}
                      {convertToLocale({
                        amount: cart.shipping_methods!.at(-1)!.amount!,
                        currency_code: cart?.currency_code,
                      })}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <Divider className="mt-2" />
    </div>
  )
}

export default Shipping