"use client"

import { useState, useCallback, FormEvent } from "react"
import Spinner from "@modules/common/icons/spinner"

type PhoneStepProps = {
  onPhoneSubmit: (phone: string) => Promise<void>
  isLoading: boolean
  error: string | null
}

const PhoneStep = ({ onPhoneSubmit, isLoading, error }: PhoneStepProps) => {
  const [phone, setPhone] = useState("")
  const [localError, setLocalError] = useState<string | null>(null)

  const displayError = error || localError

  const validatePhone = useCallback((value: string): boolean => {
    const clean = value.replace(/[\s\-\(\)]/g, "")
    return /^09\d{9}$/.test(clean)
  }, [])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/[^0-9]/g, "").slice(0, 11)
    setPhone(value)
    if (localError) setLocalError(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!validatePhone(phone)) {
      setLocalError("لطفاً یک شماره موبایل معتبر ۱۱ رقمی وارد کنید.")
      return
    }
    await onPhoneSubmit(phone)
  }

  const isValid = validatePhone(phone) && phone.length === 11

  return (
    <div className="w-full max-w-sm mx-auto">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label
            htmlFor="phone"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            شماره موبایل
          </label>
          <div className="relative">
            <input
              id="phone"
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={handleChange}
              placeholder="09123456789"
              autoComplete="tel"
              autoFocus
              dir="ltr"
              className={`w-full h-12 px-4 text-left text-base border-2 rounded-xl outline-none transition-all duration-200 bg-white ${
                displayError
                  ? "border-rose-300 focus:border-rose-500"
                  : "border-slate-200 focus:border-indigo-500"
              }`}
            />
          </div>
          {displayError && (
            <p className="text-rose-500 text-xs mt-1.5 flex items-center gap-1">
              <svg
                className="w-3.5 h-3.5 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              {displayError}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={!isValid || isLoading}
          className={`w-full h-11 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 ${
            isValid && !isLoading
              ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-200 active:scale-[0.98]"
              : "bg-slate-100 text-slate-400 cursor-not-allowed"
          }`}
          data-testid="phone-submit-button"
        >
          {isLoading ? (
            <>
              <Spinner />
              در حال ارسال...
            </>
          ) : (
            "دریافت کد تایید"
          )}
        </button>
      </form>

      <p className="text-center text-xs text-slate-400 mt-6">
        با ادامه، <span className="text-indigo-500">قوانین و حریم خصوصی</span> را می‌پذیرید.
      </p>
    </div>
  )
}

export default PhoneStep