"use client"
import { RadioGroup } from "@headlessui/react"
import { isStripeLike, isManual, paymentInfoMap } from "@lib/constants"
import { initiatePaymentSession } from "@lib/data/cart"
import { CheckCircleSolid, CreditCard } from "@medusajs/icons"
import ErrorMessage from "@modules/checkout/components/error-message"
import PaymentContainer, {
  StripeCardContainer,
} from "@modules/checkout/components/payment-container"
import Divider from "@modules/common/components/divider"
import {
  Button,
  Container,
  Heading,
  Text,
  clx,
} from "@modules/common/components/ui"
import { HttpTypes } from "@medusajs/types"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useState } from "react"

const Payment = ({
  cart,
  availablePaymentMethods,
}: {
  cart: HttpTypes.StoreCart
  availablePaymentMethods: { id: string }[]
}) => {
  const activeSession = cart.payment_collection?.payment_sessions?.find(
    (paymentSession) => paymentSession.status === "pending"
  )

  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cardBrand, setCardBrand] = useState<string | null>(null)
  const [cardComplete, setCardComplete] = useState(false)
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(
    activeSession?.provider_id ?? ""
  )

  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const isOpen = searchParams.get("step") === "payment"

  const setPaymentMethod = async (method: string) => {
    setError(null)
    setSelectedPaymentMethod(method)
    if (isStripeLike(method)) {
      await initiatePaymentSession(cart, {
        provider_id: method,
      })
    }
  }

  const paidByGiftcard = !!(
    (cart as unknown as Record<string, unknown>)?.gift_cards && ((cart as unknown as Record<string, unknown>)?.gift_cards as unknown[])?.length > 0 && cart?.total === 0
  )

  const paymentReady =
    (activeSession && (cart?.shipping_methods?.length ?? 0) !== 0) || paidByGiftcard

  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams)
      params.set(name, value)

      return params.toString()
    },
    [searchParams]
  )

  const handleEdit = () => {
    router.push(pathname + "?" + createQueryString("step", "payment"), {
      scroll: false,
    })
  }

  const handleSubmit = async () => {
    setIsLoading(true)
    try {
      const shouldInputCard =
        isStripeLike(selectedPaymentMethod) && !activeSession

      const checkActiveSession =
        activeSession?.provider_id === selectedPaymentMethod

      if (!checkActiveSession) {
        await initiatePaymentSession(cart, {
          provider_id: selectedPaymentMethod,
        })
      }

      if (!shouldInputCard) {
        return router.push(
          pathname + "?" + createQueryString("step", "review"),
          {
            scroll: false,
          }
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    setError(null)
  }, [isOpen])

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-all duration-300">
      <div className="p-6">
        <div className="flex flex-row items-center justify-between mb-6">
          <Heading
            level="h2"
            className={clx(
              "flex flex-row text-xl font-bold gap-x-2 items-center",
              {
                "opacity-50 pointer-events-none select-none":
                  !isOpen && !paymentReady,
              }
            )}
          >
            <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center ml-3">
              <CreditCard className="w-5 h-5 text-orange-600" />
            </div>
            پرداخت
            {!isOpen && paymentReady && <CheckCircleSolid className="text-emerald-500 w-6 h-6 mr-2" />}
          </Heading>
          {!isOpen && paymentReady && (
            <Text>
              <button
                onClick={handleEdit}
                className="text-sm font-medium text-orange-600 hover:text-orange-800 transition-colors px-4 py-2 rounded-lg hover:bg-orange-50"
                data-testid="edit-payment-button"
              >
                ویرایش
              </button>
            </Text>
          )}
        </div>

        <div>
          <div className={isOpen ? "block" : "hidden"}>
            {!paidByGiftcard && availablePaymentMethods?.length && (
              <>
                <RadioGroup
                  value={selectedPaymentMethod}
                  onChange={(value: string) => setPaymentMethod(value)}
                  className="grid grid-cols-1 small:grid-cols-2 gap-3"
                >
                  {availablePaymentMethods.map((paymentMethod) => (
                    <RadioGroup.Option
                      key={paymentMethod.id}
                      value={paymentMethod.id}
                      className={({ active, checked }) =>
                        clx(
                          "relative flex flex-col p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 group",
                          checked
                            ? "border-orange-500 bg-orange-50 shadow-sm"
                            : "border-gray-200 bg-white hover:border-orange-300 hover:shadow-md hover:bg-gray-50"
                        )
                      }
                    >
                      {({ checked }) => (
                        <>
                          {/* Corner checkmark when selected */}
                          {checked && (
                            <div className="absolute -top-2.5 -left-2.5 w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center shadow-sm z-10">
                              <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            </div>
                          )}

                          {/* Top row: Icon + Name */}
                          <div className="flex items-start gap-3">
                            <div className={clx(
                              "w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-all",
                              checked
                                ? "bg-orange-100 text-orange-600"
                                : "bg-gray-100 text-gray-500 group-hover:bg-orange-50 group-hover:text-orange-500"
                            )}>
                              {paymentInfoMap[paymentMethod.id]?.icon || (
                                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
                                  <line x1="1" y1="10" x2="23" y2="10" />
                                </svg>
                              )}
                            </div>
                            <div>
                              <p className={clx(
                                "text-sm font-bold",
                                checked ? "text-orange-700" : "text-gray-900"
                              )}>
                                {paymentInfoMap[paymentMethod.id]?.title || paymentMethod.id}
                              </p>
                              <div className="mt-1">
                                {isManual(paymentMethod.id) && process.env.NODE_ENV === "development" && (
                                  <span className="text-xs text-orange-500">توجه: صرفاً جهت تست</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Stripe card input */}
                          {isStripeLike(paymentMethod.id) && checked && (
                            <div className="mt-4">
                              <StripeCardContainer
                                paymentProviderId={paymentMethod.id}
                                selectedPaymentOptionId={selectedPaymentMethod}
                                paymentInfoMap={paymentInfoMap}
                                setCardBrand={setCardBrand}
                                setError={setError}
                                setCardComplete={setCardComplete}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </RadioGroup.Option>
                  ))}
                </RadioGroup>
              </>
            )}

            {paidByGiftcard && (
              <div className="flex flex-col w-1/3">
                <Text className="txt-medium-plus text-ui-fg-base mb-1">
                  روش پرداخت
                </Text>
                <Text
                  className="txt-medium text-ui-fg-subtle"
                  data-testid="payment-method-summary"
                >
                  کارت هدیه
                </Text>
              </div>
            )}

            <ErrorMessage
              error={error}
              data-testid="payment-method-error-message"
            />

            <Button
              size="large"
              className="mt-6 w-full h-12 bg-gradient-to-l from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-bold rounded-xl shadow-lg shadow-orange-200 hover:shadow-xl hover:shadow-orange-300 transition-all duration-200"
              onClick={handleSubmit}
              isLoading={isLoading}
              disabled={
                (isStripeLike(selectedPaymentMethod) && !cardComplete) ||
                (!selectedPaymentMethod && !paidByGiftcard)
              }
              data-testid="submit-payment-button"
            >
              {!activeSession && isStripeLike(selectedPaymentMethod)
                ? "وارد کردن اطلاعات کارت"
                : "ادامه به مرور سفارش"}
            </Button>
          </div>

          <div className={isOpen ? "hidden" : "block"}>
            {cart && paymentReady && activeSession ? (
              <div className="flex items-start gap-x-1 w-full">
                <div className="flex flex-col w-1/3">
                  <Text className="txt-medium-plus text-ui-fg-base mb-1">
                    روش پرداخت
                  </Text>
                  <Text
                    className="txt-medium text-ui-fg-subtle"
                    data-testid="payment-method-summary"
                  >
                    {paymentInfoMap[activeSession?.provider_id]?.title ||
                      activeSession?.provider_id}
                  </Text>
                </div>
                <div className="flex flex-col w-1/3">
                  <Text className="txt-medium-plus text-ui-fg-base mb-1">
                    جزئیات پرداخت
                  </Text>
                  <div
                    className="flex gap-2 txt-medium text-ui-fg-subtle items-center"
                    data-testid="payment-details-summary"
                  >
                    <Container className="flex items-center h-7 w-fit p-2 bg-ui-button-neutral-hover">
                      {paymentInfoMap[selectedPaymentMethod]?.icon || (
                        <CreditCard />
                      )}
                    </Container>
                    <Text>
                      {isStripeLike(selectedPaymentMethod) && cardBrand
                        ? cardBrand
                        : "مرحله دیگری ظاهر خواهد شد"}
                    </Text>
                  </div>
                </div>
              </div>
            ) : paidByGiftcard ? (
              <div className="flex flex-col w-1/3">
                <Text className="txt-medium-plus text-ui-fg-base mb-1">
                  روش پرداخت
                </Text>
                <Text
                  className="txt-medium text-ui-fg-subtle"
                  data-testid="payment-method-summary"
                >
                  کارت هدیه
                </Text>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <Divider className="mt-2" />
    </div>
  )
}

export default Payment