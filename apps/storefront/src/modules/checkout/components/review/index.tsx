"use client"

import { Heading, Text, clx } from "@modules/common/components/ui"

import PaymentButton from "../payment-button"
import { useSearchParams } from "next/navigation"
import { HttpTypes } from "@medusajs/types"

const Review = ({ cart }: { cart: HttpTypes.StoreCart }) => {
  const searchParams = useSearchParams()

  const isOpen = searchParams.get("step") === "review"

  const paidByGiftcard = !!(
    (cart as unknown as Record<string, unknown>)?.gift_cards && ((cart as unknown as Record<string, unknown>)?.gift_cards as unknown[])?.length > 0 && cart?.total === 0
  )

  const previousStepsCompleted =
    cart.shipping_address &&
    (cart.shipping_methods?.length ?? 0) > 0 &&
    (cart.payment_collection || paidByGiftcard)

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-all duration-300">
      <div className="p-6">
        <div className="flex flex-row items-center justify-between mb-6">
          <Heading
            level="h2"
            className={clx(
              "flex flex-row text-xl font-bold gap-x-2 items-center",
              {
                "opacity-50 pointer-events-none select-none": !isOpen,
              }
            )}
          >
            <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center ml-3">
              <svg className="w-5 h-5 text-orange-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
            </div>
            مرور سفارش
          </Heading>
        </div>
        {isOpen && previousStepsCompleted && (
          <>
            <div className="flex items-start gap-x-1 w-full mb-6">
              <div className="w-full p-4 bg-amber-50 rounded-xl border border-amber-100">
                <Text className="text-sm text-amber-800 leading-6">
                  با کلیک بر دکمه ثبت سفارش، تأیید می‌کنید که شرایط استفاده، شرایط فروش و سیاست بازگشت را مطالعه، درک و پذیرفته‌اید و اذعان می‌دارید که سیاست حریم خصوصی فروشگاه را مطالعه کرده‌اید.
                </Text>
              </div>
            </div>
            <PaymentButton cart={cart} data-testid="submit-order-button" />
          </>
        )}
      </div>
    </div>
  )
}

export default Review
