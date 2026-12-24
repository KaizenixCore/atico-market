"use client"


import {
  deleteCustomerAddress,
  updateCustomerAddress,
} from "@lib/data/customer"
import useToggleState from "@lib/hooks/use-toggle-state"
import { PencilSquare as Edit, Trash } from "@medusajs/icons"
import { HttpTypes } from "@medusajs/types"
import { SubmitButton } from "@modules/checkout/components/submit-button"
import Input from "@modules/common/components/input"
import Modal from "@modules/common/components/modal"
import { Button, Heading, Text, clx } from "@modules/common/components/ui"
import Spinner from "@modules/common/icons/spinner"
import IranCombobox from "@modules/common/components/iran-combobox"
import { iranProvinces, getCitiesByProvince } from "@lib/data/iran-cities"
import React, { useActionState, useEffect, useState } from "react"

const MapPinIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

type EditAddressProps = {
  region: HttpTypes.StoreRegion
  address: HttpTypes.StoreCustomerAddress
  isActive?: boolean
}

const EditAddress: React.FC<EditAddressProps> = ({
  region,
  address,
  isActive = false,
}) => {
  const [removing, setRemoving] = useState(false)
  const [successState, setSuccessState] = useState(false)
  const { state, open, close: closeModal } = useToggleState(false)

  const [province, setProvince] = useState(address.province || "")
  const [city, setCity] = useState(address.city || "")
  const [provinceError, setProvinceError] = useState("")
  const [cityError, setCityError] = useState("")

  const [formState, formAction] = useActionState(updateCustomerAddress, {
    success: false,
    error: null,
  } as { success: boolean; error: string | null })

  // Keep combobox state in sync if the address prop is refreshed
  useEffect(() => {
    setProvince(address.province || "")
    setCity(address.city || "")
  }, [address.province, address.city])

  const close = () => {
    setSuccessState(false)
    setProvince(address.province || "")
    setCity(address.city || "")
    closeModal()
  }

  useEffect(() => {
    if (successState) {
      close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [successState])

  useEffect(() => {
    if (formState.success) {
      setSuccessState(true)
    }
  }, [formState])

  const removeAddress = async () => {
    setRemoving(true)
    await deleteCustomerAddress(address.id)
    setRemoving(false)
  }

  const provinceOptions = iranProvinces.map((p) => ({
    value: p.name,
    label: p.name,
  }))

  const cityOptions = province
    ? getCitiesByProvince(province).map((c) => ({
        value: c.name,
        label: c.name,
      }))
    : []

  const handleProvinceChange = (value: string) => {
    setProvinceError("")
    setProvince(value)
    setCity("")
  }

  const handleCityChange = (value: string) => {
    setCityError("")
    setCity(value)
  }

  return (
    <>
      <div
        className={clx(
          "border rounded-xl p-5 min-h-[160px] h-full w-full flex flex-col justify-between transition-all duration-200 bg-white hover:shadow-md",
          {
            "border-orange-500 ring-1 ring-orange-200": isActive,
            "border-gray-100 hover:border-gray-200": !isActive,
          }
        )}
        data-testid="address-container"
      >
        <div className="flex flex-col gap-1">
          <Text className="text-sm font-bold text-gray-900" data-testid="address-province-city">
            {address.province && `${address.province}، `}{address.city}
          </Text>
          <Text className="text-sm text-gray-700" data-testid="address-address">
            {address.address_1}
          </Text>
          <Text className="text-xs text-gray-400" data-testid="address-postal-code">
            کد پستی: {address.postal_code}
          </Text>
        </div>
        <div className="flex items-center gap-x-3 mt-3 pt-3 border-t border-gray-50">
          <button
            className="text-xs font-medium text-orange-600 hover:text-orange-800 flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-orange-50 transition-colors"
            onClick={open}
            data-testid="address-edit-button"
          >
            <Edit className="w-3.5 h-3.5" />
            ویرایش
          </button>
          <button
            className="text-xs font-medium text-rose-500 hover:text-rose-700 flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-rose-50 transition-colors"
            onClick={removeAddress}
            data-testid="address-delete-button"
          >
            {removing ? <Spinner /> : <Trash className="w-3.5 h-3.5" />}
            حذف
          </button>
        </div>
      </div>

      <Modal isOpen={state} close={close} data-testid="edit-address-modal">
        <Modal.Title>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center">
              <MapPinIcon className="w-5 h-5 text-orange-600" />
            </div>
            <Heading className="text-xl font-bold text-gray-900">ویرایش آدرس</Heading>
          </div>
        </Modal.Title>
        <form action={formAction}>
          <input type="hidden" name="addressId" value={address.id} />
          <input type="hidden" name="country_code" value="ir" />
          <Modal.Body>
            <div className="flex flex-col gap-y-4">
              {/* Row 1: Province + City */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <IranCombobox
                  label="استان"
                  placeholder="انتخاب استان"
                  options={provinceOptions}
                  value={province}
                  onChange={handleProvinceChange}
                  name="province"
                  required
                  error={provinceError}
                  dataTestid="province-select"
                />
                <IranCombobox
                  label="شهرستان / شهر"
                  placeholder={province ? "انتخاب شهرستان" : "ابتدا استان را انتخاب کنید"}
                  options={cityOptions}
                  value={city}
                  onChange={handleCityChange}
                  name="city"
                  required
                  disabled={!province}
                  error={cityError}
                  dataTestid="city-select"
                />
              </div>

              {/* Row 2: Postal code */}
              <Input
                label="کد پستی"
                name="postal_code"
                required
                autoComplete="postal-code"
                defaultValue={address.postal_code || undefined}
                placeholder="1234567890"
                data-testid="postal-code-input"
              />

              {/* Row 3: Full address */}
              <Input
                label="آدرس کامل"
                name="address_1"
                required
                autoComplete="address-line1"
                defaultValue={address.address_1 || undefined}
                data-testid="address-1-input"
              />
            </div>
            {formState.error && (
              <div className="text-rose-500 text-small-regular py-2 mt-2">
                {formState.error}
              </div>
            )}
          </Modal.Body>
          <Modal.Footer>
            <div className="flex gap-3 mt-6">
              <Button
                type="reset"
                variant="secondary"
                onClick={close}
                className="h-10"
                data-testid="cancel-button"
              >
                انصراف
              </Button>
              <SubmitButton
                className="h-10 bg-gradient-to-l from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-medium rounded-xl shadow-lg shadow-orange-200 hover:shadow-xl hover:shadow-orange-300 transition-all duration-200"
                data-testid="save-button"
              >
                ذخیره آدرس
              </SubmitButton>
            </div>
          </Modal.Footer>
        </form>
      </Modal>
    </>
  )
}

export default EditAddress