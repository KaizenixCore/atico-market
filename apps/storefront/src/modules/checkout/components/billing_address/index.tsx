"use client"

import { HttpTypes } from "@medusajs/types"
import Input from "@modules/common/components/input"
import IranCombobox from "@modules/common/components/iran-combobox"
import { iranProvinces, getCitiesByProvince } from "@lib/data/iran-cities"
import React, { useState } from "react"

const BillingAddress = ({ cart }: { cart: HttpTypes.StoreCart | null }) => {
  const [formData, setFormData] = useState<Record<string, string>>({
    "billing_address.first_name": cart?.billing_address?.first_name || "",
    "billing_address.last_name": cart?.billing_address?.last_name || "",
    "billing_address.address_1": cart?.billing_address?.address_1 || "",
    "billing_address.company": cart?.billing_address?.company || "",
    "billing_address.postal_code": cart?.billing_address?.postal_code || "",
    "billing_address.city": cart?.billing_address?.city || "",
    "billing_address.country_code": cart?.billing_address?.country_code || "ir",
    "billing_address.province": cart?.billing_address?.province || "",
    "billing_address.phone": cart?.billing_address?.phone || "",
  })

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

  const cityOptions = formData["billing_address.province"]
    ? getCitiesByProvince(formData["billing_address.province"]).map((c) => ({
        value: c.name,
        label: c.name,
      }))
    : []

  const handleProvinceChange = (province: string) => {
    setFormData((prev) => ({
      ...prev,
      "billing_address.province": province,
      "billing_address.city": "",
    }))
  }

  const handleCityChange = (city: string) => {
    setFormData((prev) => ({
      ...prev,
      "billing_address.city": city,
    }))
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Hidden country field */}
        <input
          type="hidden"
          name="billing_address.country_code"
          value="ir"
        />
        <Input
          label="نام"
          name="billing_address.first_name"
          autoComplete="given-name"
          value={formData["billing_address.first_name"]}
          onChange={handleChange}
          required
          data-testid="billing-first-name-input"
        />
        <Input
          label="نام خانوادگی"
          name="billing_address.last_name"
          autoComplete="family-name"
          value={formData["billing_address.last_name"]}
          onChange={handleChange}
          required
          data-testid="billing-last-name-input"
        />
        {/* Address - full width */}
        <div className="col-span-1 md:col-span-2">
          <Input
            label="آدرس کامل"
            name="billing_address.address_1"
            autoComplete="address-line1"
            value={formData["billing_address.address_1"]}
            onChange={handleChange}
            required
            data-testid="billing-address-input"
          />
        </div>
        <Input
          label="شرکت / واحد سازمانی (اختیاری)"
          name="billing_address.company"
          value={formData["billing_address.company"]}
          onChange={handleChange}
          autoComplete="organization"
          data-testid="billing-company-input"
        />
        <Input
          label="کد پستی"
          name="billing_address.postal_code"
          autoComplete="postal-code"
          value={formData["billing_address.postal_code"]}
          onChange={handleChange}
          required
          data-testid="billing-postal-input"
        />
        {/* Province - Combobox */}
        <IranCombobox
          label="استان"
          placeholder="انتخاب استان"
          options={provinceOptions}
          value={formData["billing_address.province"]}
          onChange={handleProvinceChange}
          name="billing_address.province"
          required
          dataTestid="billing-province-select"
        />
        {/* City - Combobox */}
        <IranCombobox
          label="شهرستان / شهر"
          placeholder={
            formData["billing_address.province"]
              ? "انتخاب شهرستان"
              : "ابتدا استان را انتخاب کنید"
          }
          options={cityOptions}
          value={formData["billing_address.city"]}
          onChange={handleCityChange}
          name="billing_address.city"
          required
          disabled={!formData["billing_address.province"]}
          dataTestid="billing-city-select"
        />
        {/* Country display */}
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span className="font-medium text-gray-700">کشور:</span>
          <span className="text-gray-600">ایران</span>
        </div>
        <Input
          label="شماره موبایل"
          name="billing_address.phone"
          autoComplete="tel"
          value={formData["billing_address.phone"]}
          onChange={handleChange}
          data-testid="billing-phone-input"
        />
      </div>
    </>
  )
}

export default BillingAddress