"use client"

import { isStripeLike } from "@lib/constants"
import { HttpTypes } from "@medusajs/types"
import { Elements, CardElement, useStripe, useElements } from "@stripe/react-stripe-js"
import { loadStripe } from "@stripe/stripe-js"

const stripeKey =
  process.env.NEXT_PUBLIC_STRIPE_KEY ||
  process.env.NEXT_PUBLIC_MEDUSA_PAYMENTS_PUBLISHABLE_KEY

const stripePromise = stripeKey ? loadStripe(stripeKey) : null

export default function StripeContainer({
  paymentProviderId,
  cart,
  setCardComplete,
  setCardBrand,
  setError,
}: {
  paymentProviderId: string
  cart: HttpTypes.StoreCart
  setCardComplete: (v: boolean) => void
  setCardBrand: (v: string | null) => void
  setError: (v: string | null) => void
}) {
  if (!isStripeLike(paymentProviderId) || !stripePromise) {
    return null
  }

  const paymentSession = cart.payment_collection?.payment_sessions?.find(
    (s) => s.status === "pending"
  )

  if (!paymentSession?.data?.client_secret) {
    return (
      <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
        <p className="text-xs text-gray-500">در حال بارگذاری درگاه پرداخت...</p>
      </div>
    )
  }

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret: paymentSession.data.client_secret as string,
        appearance: { theme: "stripe" },
      }}
    >
      <StripeCardInput
        setCardComplete={setCardComplete}
        setCardBrand={setCardBrand}
        setError={setError}
      />
    </Elements>
  )
}

function StripeCardInput({
  setCardComplete,
  setCardBrand,
  setError,
}: {
  setCardComplete: (v: boolean) => void
  setCardBrand: (v: string | null) => void
  setError: (v: string | null) => void
}) {
  const stripe = useStripe()
  const elements = useElements()

  return (
    <div className="p-3 bg-white rounded-lg border border-gray-200">
      <CardElement
        options={{
          style: {
            base: {
              fontSize: "14px",
              color: "#1f2937",
              "::placeholder": {
                color: "#9ca3af",
              },
            },
            invalid: {
              color: "#e11d48",
            },
          },
        }}
        onChange={(e) => {
          setCardComplete(e.complete)
          if (e.brand) setCardBrand(e.brand)
          if (e.error) setError(e.error.message)
          else setError(null)
        }}
      />
    </div>
  )
}