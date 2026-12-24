import ItemsTemplate from "./items"
import Summary from "./summary"
import EmptyCartMessage from "../components/empty-cart-message"
import SignInPrompt from "../components/sign-in-prompt"
import Divider from "@modules/common/components/divider"
import { HttpTypes } from "@medusajs/types"

const CartTemplate = ({
  cart,
  customer,
}: {
  cart: HttpTypes.StoreCart | null
  customer: HttpTypes.StoreCustomer | null
}) => {
  return (
    <div className="py-8" dir="rtl">
      <div className="content-container" data-testid="cart-container">
        {cart?.items?.length ? (
          <>
            {/* Header */}
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">سبد خرید</h1>
              <p className="mt-1 text-sm text-slate-500">
                محصولات انتخاب‌شده خود را بررسی کنید.
              </p>
            </div>

            {/* Main grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Products section */}
              <section className="lg:col-span-2">
                {!customer && (
                  <div className="mb-6">
                    <SignInPrompt />
                  </div>
                )}
                <ItemsTemplate cart={cart} />
              </section>

              {/* Order summary sidebar */}
              <aside className="lg:col-span-1">
                <div className="sticky top-24">
                  {cart && cart.region && (
                    <Summary cart={cart} />
                  )}
                </div>
              </aside>
            </div>
          </>
        ) : (
          <EmptyCartMessage />
        )}
      </div>
    </div>
  )
}

export default CartTemplate