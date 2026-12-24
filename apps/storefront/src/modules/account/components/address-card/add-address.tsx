"use client"

import { Plus } from "@medusajs/icons"
import { Button, Heading } from "@modules/common/components/ui"
import { useActionState, useEffect, useState } from "react"

import { addCustomerAddress } from "@lib/data/customer"
import useToggleState from "@lib/hooks/use-toggle-state"
import { HttpTypes } from "@medusajs/types"
import { SubmitButton } from "@modules/checkout/components/submit-button"
import Input from "@modules/common/components/input"
import Modal from "@modules/common/components/modal"
import IranCombobox from "@modules/common/components/iran-combobox"
import { iranProvinces, getCitiesByProvince } from "@lib/data/iran-cities"

const MapPinIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

const AddAddress = ({
  region,
  addresses,
}: {
  region: HttpTypes.StoreRegion
  addresses: HttpTypes.StoreCustomerAddress[]
}) => {
  const [successState, setSuccessState] = useState(false)
  const { state, open, close: closeModal } = useToggleState(false)

  const [province, setProvince] = useState("")
  const [city, setCity] = useState("")
  const [provinceError, setProvinceError] = useState("")
  const [cityError, setCityError] = useState("")

  const [formState, formAction] = useActionState(addCustomerAddress, {
    success: false,
    error: null,
  } as { success: boolean; error: string | null })

  const close = () => {
    setSuccessState(false)
    setProvince("")
    setCity("")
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
      <button
        onClick={open}
        className="border-2 border-dashed border-gray-200 hover:border-orange-400 rounded-xl p-6 min-h-[180px] h-full w-full flex flex-col items-center justify-center gap-3 transition-all duration-200 hover:bg-orange-50/50 group"
        data-testid="add-address-button"
      >
        <div className="w-12 h-12 rounded-xl bg-orange-50 flex items-center justify-center group-hover:bg-orange-100 transition-colors">
          <Plus className="text-orange-500 w-6 h-6" />
        </div>
        <span className="text-sm font-medium text-gray-600 group-hover:text-orange-600 transition-colors">افزودن آدرس جدید</span>
      </button>

      <Modal isOpen={state} close={close} data-testid="add-address-modal">
        <Modal.Title>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center">
              <MapPinIcon className="w-5 h-5 text-orange-600" />
            </div>
            <Heading className="text-xl font-bold text-gray-900">افزودن آدرس</Heading>
          </div>
        </Modal.Title>
        <form action={formAction}>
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
                placeholder="1234567890"
                data-testid="postal-code-input"
              />

              {/* Row 3: Full address */}
              <Input
                label="آدرس کامل"
                name="address_1"
                required
                autoComplete="address-line1"
                data-testid="address-1-input"
              />
            </div>
            {formState.error && (
              <div
                className="text-rose-500 text-small-regular py-2 mt-2"
                data-testid="address-error"
              >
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

export default AddAddress