"use client"
import { setAddresses } from "@lib/data/cart"
import useToggleState from "@lib/hooks/use-toggle-state"
import compareAddresses from "@lib/util/compare-addresses"
import { CheckCircleSolid, MapPin, EnvelopeSolid, Phone } from "@medusajs/icons"
import { HttpTypes } from "@medusajs/types"
import Divider from "@modules/common/components/divider"
import { Heading, Text } from "@modules/common/components/ui"
import Spinner from "@modules/common/icons/spinner"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useActionState } from "react"
import BillingAddress from "../billing_address"
import ErrorMessage from "../error-message"
import ShippingAddress from "../shipping-address"
import { SubmitButton } from "../submit-button"

// Inline SVG icons
const HomeIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  </svg>
)

const ContactIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
)

const BillIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
    <line x1="8" y1="21" x2="16" y2="21" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </svg>
)

const Addresses = ({
  cart,
  customer,
}: {
  cart: HttpTypes.StoreCart | null
  customer: HttpTypes.StoreCustomer | null
}) => {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const isOpen = searchParams.get("step") === "address"

  const { state: sameAsBilling, toggle: toggleSameAsBilling } = useToggleState(
    cart?.shipping_address && cart?.billing_address
      ? compareAddresses(cart?.shipping_address, cart?.billing_address)
      : true
  )

  const handleEdit = () => {
    router.push(pathname + "?step=address")
  }

  const [message, formAction] = useActionState(setAddresses, null)

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-all duration-300">
      <div className="flex flex-row items-center justify-between p-6 pb-0">
        <Heading
          level="h2"
          className="flex flex-row text-xl font-bold gap-x-2 items-center text-gray-900"
        >
          <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center ml-3">
            <HomeIcon className="w-5 h-5 text-orange-600" />
          </div>
          آدرس تحویل
          {!isOpen && <CheckCircleSolid className="text-emerald-500 w-6 h-6 mr-2" />}
        </Heading>
        {!isOpen && cart?.shipping_address && (
          <Text>
            <button
              onClick={handleEdit}
              className="text-sm font-medium text-orange-600 hover:text-orange-800 transition-colors px-4 py-2 rounded-lg hover:bg-orange-50"
              data-testid="edit-address-button"
            >
              ویرایش
            </button>
          </Text>
        )}
      </div>

      <div className="p-6">
        {isOpen ? (
          <form action={formAction}>
            <div className="pb-4">
              <ShippingAddress
                customer={customer}
                checked={sameAsBilling}
                onChange={toggleSameAsBilling}
                cart={cart}
              />

              {!sameAsBilling && (
                <div className="mt-6 pt-6 border-t border-gray-100">
                  <Heading
                    level="h2"
                    className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-6"
                  >
                    <div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center">
                      <BillIcon />
                    </div>
                    آدرس صورتحساب
                  </Heading>
                  <BillingAddress cart={cart} />
                </div>
              )}

              <SubmitButton className="w-full mt-6 h-12 bg-gradient-to-l from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-bold rounded-xl shadow-lg shadow-orange-200 hover:shadow-xl hover:shadow-orange-300 transition-all duration-200" data-testid="submit-address-button">
                ادامه به روش ارسال
              </SubmitButton>
              <ErrorMessage error={message} data-testid="address-error-message" />
            </div>
          </form>
        ) : (
          <div>
            <div className="text-sm">
              {cart && cart.shipping_address ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 bg-gray-50 rounded-xl border border-gray-100" data-testid="shipping-address-summary">
                    <div className="flex items-center gap-2 mb-2">
                      <HomeIcon className="w-4 h-4 text-orange-500" />
                      <Text className="text-xs font-semibold text-gray-700">آدرس تحویل</Text>
                    </div>
                    <Text className="text-sm font-medium text-gray-900">
                      {cart.shipping_address.first_name}{" "}
                      {cart.shipping_address.last_name}
                    </Text>
                    <Text className="text-xs text-gray-500 mt-1">
                      {cart.shipping_address.address_1}{" "}
                      {cart.shipping_address.address_2}
                    </Text>
                    <Text className="text-xs text-gray-500">
                      {cart.shipping_address.postal_code},{" "}
                      {cart.shipping_address.city}
                    </Text>
                    <Text className="text-xs text-gray-500">ایران</Text>
                  </div>

                  <div className="p-4 bg-gray-50 rounded-xl border border-gray-100" data-testid="shipping-contact-summary">
                    <div className="flex items-center gap-2 mb-2">
                      <ContactIcon />
                      <Text className="text-xs font-semibold text-gray-700">تماس</Text>
                    </div>
                    <Text className="text-xs text-gray-900">{cart.shipping_address.phone}</Text>
                    <Text className="text-xs text-gray-500 mt-1">{cart.email}</Text>
                  </div>

                  <div className="p-4 bg-gray-50 rounded-xl border border-gray-100" data-testid="billing-address-summary">
                    <div className="flex items-center gap-2 mb-2">
                      <BillIcon />
                      <Text className="text-xs font-semibold text-gray-700">آدرس صورتحساب</Text>
                    </div>
                    {sameAsBilling ? (
                      <Text className="text-xs text-gray-600">
                        آدرس صورتحساب و تحویل یکسان هستند.
                      </Text>
                    ) : (
                      <>
                        <Text className="text-sm font-medium text-gray-900">
                          {cart.billing_address?.first_name}{" "}
                          {cart.billing_address?.last_name}
                        </Text>
                        <Text className="text-xs text-gray-500 mt-1">
                          {cart.billing_address?.address_1}{" "}
                          {cart.billing_address?.address_2}
                        </Text>
                        <Text className="text-xs text-gray-500">
                          {cart.billing_address?.postal_code},{" "}
                          {cart.billing_address?.city}
                        </Text>
                        <Text className="text-xs text-gray-500">ایران</Text>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center py-8">
                  <Spinner />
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

export default Addresses