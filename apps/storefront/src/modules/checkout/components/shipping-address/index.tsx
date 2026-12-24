"use client"

import { HttpTypes } from "@medusajs/types"
import { Container } from "@modules/common/components/ui"
import Checkbox from "@modules/common/components/checkbox"
import Input from "@modules/common/components/input"
import IranCombobox from "@modules/common/components/iran-combobox"
import { iranProvinces, getCitiesByProvince } from "@lib/data/iran-cities"
import { mapKeys } from "lodash"
import React, { useEffect, useMemo, useState } from "react"

const MapPinIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

const PlusIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
  </svg>
)

const ShippingAddress = ({
  customer,
  cart,
  checked,
  onChange,
}: {
  customer: HttpTypes.StoreCustomer | null
  cart: HttpTypes.StoreCart | null
  checked: boolean
  onChange: () => void
}) => {
  const [formData, setFormData] = useState<Record<string, string>>({
    "shipping_address.first_name": cart?.shipping_address?.first_name || customer?.first_name || "",
    "shipping_address.last_name": cart?.shipping_address?.last_name || customer?.last_name || "",
    "shipping_address.address_1": cart?.shipping_address?.address_1 || "",
    "shipping_address.postal_code": cart?.shipping_address?.postal_code || "",
    "shipping_address.city": cart?.shipping_address?.city || "",
    "shipping_address.country_code": cart?.shipping_address?.country_code || "ir",
    "shipping_address.province": cart?.shipping_address?.province || "",
    "shipping_address.phone": cart?.shipping_address?.phone || customer?.phone || "",
  })

  const [provinceError, setProvinceError] = useState("")
  const [cityError, setCityError] = useState("")
  const [showNewForm, setShowNewForm] = useState(false)

  const countriesInRegion = useMemo(
    () => cart?.region?.countries?.map((c) => c.iso_2),
    [cart?.region]
  )

  // check if customer has saved addresses that are in the current region
  const addressesInRegion = useMemo(
    () =>
      customer?.addresses.filter(
        (a) => a.country_code && countriesInRegion?.includes(a.country_code)
      ),
    [customer?.addresses, countriesInRegion]
  )

  const setFormAddress = (
    address?: HttpTypes.StoreCartAddress,
    email?: string
  ) => {
    if (address) {
      setFormData((prevState: Record<string, string>) => ({
        ...prevState,
        "shipping_address.first_name": address?.first_name || "",
        "shipping_address.last_name": address?.last_name || "",
        "shipping_address.address_1": address?.address_1 || "",
        "shipping_address.company": address?.company || "",
        "shipping_address.postal_code": address?.postal_code || "",
        "shipping_address.city": address?.city || "",
        "shipping_address.country_code": address?.country_code || "ir",
        "shipping_address.province": address?.province || "",
        "shipping_address.phone": address?.phone || "",
      }))
    }

    if (email) {
      setFormData((prevState: Record<string, string>) => ({
        ...prevState,
        email: email,
      }))
    }
  }

  useEffect(() => {
    // Ensure cart is not null and has a shipping_address before setting form data
    if (cart && cart.shipping_address) {
      setFormAddress(cart?.shipping_address, cart?.email)
    }

    if (cart && !cart.email && customer?.email) {
      setFormAddress(undefined, customer.email)
    }

    // Auto-fill phone from customer profile if not already set
    if (customer?.phone && !formData["shipping_address.phone"]) {
      setFormData((prev) => ({
        ...prev,
        "shipping_address.phone": customer.phone || "",
      }))
    }

    // Auto-fill name from customer profile
    if (customer?.first_name && !formData["shipping_address.first_name"]) {
      setFormData((prev) => ({
        ...prev,
        "shipping_address.first_name": customer.first_name || "",
        "shipping_address.last_name": customer.last_name || "",
      }))
    }
  }, [cart])

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLInputElement | HTMLSelectElement
    >
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
  }

  const provinceOptions = iranProvinces.map((p) => ({
    value: p.name,
    label: p.name,
  }))

  const cityOptions = formData["shipping_address.province"]
    ? getCitiesByProvince(formData["shipping_address.province"]).map((c) => ({
        value: c.name,
        label: c.name,
      }))
    : []

  const handleProvinceChange = (province: string) => {
    setProvinceError("")
    setFormData((prev) => ({
      ...prev,
      "shipping_address.province": province,
      "shipping_address.city": "", // clear city when province changes
    }))
  }

  const handleCityChange = (city: string) => {
    setCityError("")
    setFormData((prev) => ({
      ...prev,
      "shipping_address.city": city,
    }))
  }

  const isAddressSelected = formData["shipping_address.address_1"] && formData["shipping_address.province"]

  return (
    <>
      {/* Hidden fields for name and phone (submitted to setAddresses) */}
      <input type="hidden" name="shipping_address.first_name" value={customer?.first_name || ""} />
      <input type="hidden" name="shipping_address.last_name" value={customer?.last_name || ""} />
      <input type="hidden" name="shipping_address.phone" value={customer?.phone || ""} />
      <input type="hidden" name="shipping_address.country_code" value="ir" />

      {/* Saved address cards */}
      {customer && (addressesInRegion?.length || 0) > 0 && !showNewForm && (
        <Container className="mb-6 flex flex-col gap-y-4 p-5">
          <p className="text-sm font-medium text-gray-700">
            {`${customer.first_name} عزیز، یکی از آدرس‌های خود را انتخاب کنید:`}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {addressesInRegion?.map((address) => {
              const isSelected =
                formData["shipping_address.address_1"] === address.address_1 &&
                formData["shipping_address.province"] === address.province
              return (
                <button
                  key={address.id}
                  type="button"
                  onClick={() => {
                    setShowNewForm(false)
                    setFormAddress(address as HttpTypes.StoreCartAddress)
                  }}
                  className={`
                    text-right w-full p-4 rounded-xl border transition-all duration-200
                    ${isSelected
                      ? "border-orange-500 bg-orange-50/50 ring-1 ring-orange-200"
                      : "border-gray-100 bg-white hover:border-orange-300 hover:shadow-sm"
                    }
                  `}
                  data-testid="saved-address-card"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isSelected ? "bg-orange-100" : "bg-gray-50"}`}>
                      <MapPinIcon className={`w-4 h-4 ${isSelected ? "text-orange-600" : "text-gray-400"}`} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-bold text-gray-900 truncate">
                        {address.province && `${address.province}، `}{address.city}
                      </span>
                      <span className="text-xs text-gray-600 mt-0.5 line-clamp-2">
                        {address.address_1}
                      </span>
                      <span className="text-xs text-gray-400 mt-0.5">
                        کد پستی: {address.postal_code}
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
            {/* Add new address card */}
            <button
              type="button"
              onClick={() => {
                setShowNewForm(true)
                setFormData((prev) => ({
                  ...prev,
                  "shipping_address.address_1": "",
                  "shipping_address.postal_code": "",
                  "shipping_address.city": "",
                  "shipping_address.province": "",
                }))
              }}
              className="text-right w-full p-4 rounded-xl border-2 border-dashed border-gray-200 hover:border-orange-400 bg-white hover:bg-orange-50/50 transition-all duration-200 group"
              data-testid="add-new-address-card"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center group-hover:bg-orange-100 transition-colors">
                  <PlusIcon className="w-4 h-4 text-gray-400 group-hover:text-orange-500" />
                </div>
                <span className="text-sm font-medium text-gray-500 group-hover:text-orange-600 transition-colors">
                  افزودن آدرس جدید
                </span>
              </div>
            </button>
          </div>
        </Container>
      )}

      {/* Address form (shown when no saved addresses or "add new" is clicked) */}
      {(!customer || !(addressesInRegion?.length || 0) || showNewForm) && (
        <div className="flex flex-col gap-y-4">
          {/* Row 1: Province + City */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <IranCombobox
              label="استان"
              placeholder="انتخاب استان"
              options={provinceOptions}
              value={formData["shipping_address.province"]}
              onChange={handleProvinceChange}
              name="shipping_address.province"
              required
              error={provinceError}
              dataTestid="shipping-province-select"
            />
            <IranCombobox
              label="شهرستان / شهر"
              placeholder={
                formData["shipping_address.province"]
                  ? "انتخاب شهرستان"
                  : "ابتدا استان را انتخاب کنید"
              }
              options={cityOptions}
              value={formData["shipping_address.city"]}
              onChange={handleCityChange}
              name="shipping_address.city"
              required
              disabled={!formData["shipping_address.province"]}
              error={cityError}
              dataTestid="shipping-city-select"
            />
          </div>

          {/* Row 2: Postal code */}
          <Input
            label="کد پستی"
            name="shipping_address.postal_code"
            autoComplete="postal-code"
            value={formData["shipping_address.postal_code"]}
            onChange={handleChange}
            required
            placeholder="1234567890"
            data-testid="shipping-postal-code-input"
          />

          {/* Row 3: Full address */}
          <Input
            label="آدرس کامل"
            name="shipping_address.address_1"
            autoComplete="address-line1"
            value={formData["shipping_address.address_1"]}
            onChange={handleChange}
            required
            data-testid="shipping-address-input"
          />
        </div>
      )}

      {/* Country display - read only */}
      <div className="mt-3 flex items-center gap-2 text-sm text-gray-500">
        <span className="font-medium text-gray-700">کشور:</span>
        <span className="text-gray-600">ایران</span>
      </div>

      <div className="my-6">
        <Checkbox
          label="آدرس صورتحساب با آدرس تحویل یکسان است"
          name="same_as_billing"
          checked={checked}
          onChange={onChange}
          data-testid="billing-address-checkbox"
        />
      </div>
    </>
  )
}

export default ShippingAddress