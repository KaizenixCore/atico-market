"use client"

import { useState, useRef, useEffect } from "react"
import Spinner from "@modules/common/icons/spinner"

type OtpStepProps = {
  phone: string
  onVerify: (code: string) => Promise<void>
  onResend: () => Promise<void>
  onBack: () => void
  isLoading: boolean
  isResending: boolean
  error: string | null
  resendAfter: number
  expiresIn: number
}

const OtpStep = ({
  phone,
  onVerify,
  onResend,
  onBack,
  isLoading,
  isResending,
  error: externalError,
  resendAfter,
  expiresIn,
}: OtpStepProps) => {
  const DIGITS = 6
  const [digits, setDigits] = useState<string[]>(Array(DIGITS).fill(""))
  const [localError, setLocalError] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(resendAfter)
  const [expiryCountdown, setExpiryCountdown] = useState(expiresIn)

  const digitsRef = useRef<string[]>(digits)
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  const error = externalError || localError

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => setCountdown((prev) => Math.max(0, prev - 1)), 1000)
    return () => clearInterval(timer)
  }, [countdown])

  useEffect(() => {
    if (expiryCountdown <= 0) return
    const timer = setInterval(() => setExpiryCountdown((prev) => Math.max(0, prev - 1)), 1000)
    return () => clearInterval(timer)
  }, [expiryCountdown])

  useEffect(() => { inputRefs.current[0]?.focus() }, [])

  const sync = (newDigits: string[]) => {
    digitsRef.current = newDigits
    setDigits(newDigits)
  }

  const handleVerify = async (e?: React.MouseEvent | React.FormEvent) => {
    e?.preventDefault?.()
    e?.stopPropagation?.()
    const code = digitsRef.current.join("")
    if (code.length !== DIGITS) {
      setLocalError("کد تایید باید ۶ رقم باشد")
      return
    }
    if (isLoading) return
    setLocalError(null)
    await onVerify(code)
  }

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return
    const digit = value.replace(/\D/g, "").slice(-1)
    const newDigits = [...digitsRef.current]
    newDigits[index] = digit
    sync(newDigits)
    if (localError) setLocalError(null)
    if (digit && index < DIGITS - 1) inputRefs.current[index + 1]?.focus()
    if (index === DIGITS - 1 && digit && codeComplete(newDigits)) {
      setTimeout(() => handleVerify(), 150)
    }
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace") {
      const newDigits = [...digitsRef.current]
      if (!newDigits[index] && index > 0) {
        newDigits[index - 1] = ""
        sync(newDigits)
        inputRefs.current[index - 1]?.focus()
      } else if (newDigits[index]) {
        newDigits[index] = ""
        sync(newDigits)
      }
    } else if (e.key === "Enter") {
      handleVerify()
    }
  }

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, DIGITS)
    const newDigits = Array(DIGITS).fill("")
    for (let i = 0; i < pasted.length; i++) newDigits[i] = pasted[i]
    sync(newDigits)
    if (pasted.length === DIGITS) {
      setTimeout(() => handleVerify(), 150)
    } else {
      inputRefs.current[pasted.length]?.focus()
    }
  }

  const codeComplete = (arr: string[]) => arr.every(d => d !== "") && arr.join("").length === DIGITS

  const isComplete = codeComplete(digits)

  return (
    <div className="w-full max-w-sm mx-auto">
      <div className="text-center mb-6">
        <h1 className="text-xl font-bold text-slate-900 mb-1">کد تایید</h1>
        <p className="text-slate-500 text-sm">کد ۶ رقمی ارسال شده به شماره زیر را وارد کنید</p>
        <div className="flex items-center justify-center gap-1.5 mt-2">
          <span className="text-slate-800 font-medium text-sm" dir="ltr">
            {phone.replace(/(\d{4})(\d{3})(\d{4})/, "$1***$3")}
          </span>
          <button type="button" onClick={onBack} className="text-indigo-500 hover:text-indigo-700 text-xs font-medium transition-colors">ویرایش شماره</button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-5">
        <div className="flex gap-2 justify-center items-center" dir="ltr" onPaste={handlePaste}>
          {Array.from({ length: DIGITS }, (_, index) => (
            <input
              key={index}
              ref={(el) => { inputRefs.current[index] = el }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={digits[index]}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              maxLength={1}
              disabled={isLoading}
              className={`w-12 h-14 text-center text-xl font-bold border-2 rounded-xl outline-none transition-all duration-200 bg-white ${
                error ? "border-rose-300 focus:border-rose-500"
                : digits[index] ? "border-indigo-500 shadow-sm shadow-indigo-100"
                : "border-slate-200 focus:border-indigo-400"
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-rose-500 text-xs flex items-center gap-1">
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleVerify}
          disabled={!isComplete || isLoading}
          className={`w-full h-12 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 ${
            isComplete && !isLoading
              ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-200 active:scale-[0.98]"
              : "bg-slate-100 text-slate-400 cursor-not-allowed"
          }`}
        >
          {isLoading ? <><Spinner /> در حال تایید...</> : "تایید کد"}
        </button>

        <div className="text-center">
          {countdown > 0 ? (
            <p className="text-slate-400 text-sm">ارسال مجدد پس از {formatTime(countdown)}</p>
          ) : (
            <button type="button" onClick={() => onResend()} disabled={isResending}
              className="text-indigo-500 hover:text-indigo-700 text-sm font-medium transition-colors disabled:text-slate-300 disabled:cursor-not-allowed">
              {isResending ? "در حال ارسال..." : "ارسال مجدد کد"}
            </button>
          )}
        </div>

        {expiryCountdown <= 30 && expiryCountdown > 0 && (
          <p className="text-amber-500 text-xs">کد تا {formatTime(expiryCountdown)} دیگر منقضی می‌شود</p>
        )}
      </div>
    </div>
  )

  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}:${s.toString().padStart(2, "0")}`
  }
}

export default OtpStep