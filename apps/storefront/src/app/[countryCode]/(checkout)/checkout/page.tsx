import { retrieveCart } from "@lib/data/cart"
import { retrieveCustomer } from "@lib/data/customer"
import PaymentWrapper from "@modules/checkout/components/payment-wrapper"
import CheckoutAuthGuard from "@modules/checkout/components/checkout-auth-guard"
import OnePageCheckout from "@modules/checkout/templates/one-page-checkout"
import { Metadata } from "next"
import { notFound } from "next/navigation"

export const metadata: Metadata = {
  title: "تکمیل سفارش",
}

export default async function Checkout() {
  const cart = await retrieveCart()

  if (!cart) {
    return notFound()
  }

  const customer = await retrieveCustomer()

  return (
    <div className="content-container py-8" dir="rtl">
      <CheckoutAuthGuard customer={customer}>
        <PaymentWrapper cart={cart}>
          <OnePageCheckout cart={cart} customer={customer} />
        </PaymentWrapper>
      </CheckoutAuthGuard>
    </div>
  )
}
