"use client"

import { useEffect, useRef, useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import PhoneStep from "../otp-auth/components/phone-step"
import OtpStep from "../otp-auth/components/otp-step"

type LoginModalProps = {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
}

const LoginModal = ({ isOpen, onClose, onSuccess }: LoginModalProps) => {
  const router = useRouter()
  const overlayRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<"phone" | "otp" | "success">("phone")
  const [phone, setPhone] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resendAfter, setResendAfter] = useState(60)
  const [expiresIn, setExpiresIn] = useState(120)

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setTimeout(() => {
        setStep("phone")
        setPhone("")
        setError(null)
        setIsLoading(false)
      }, 300)
    }
  }, [isOpen])

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handleEsc)
    return () => document.removeEventListener("keydown", handleEsc)
  }, [isOpen, onClose])

  // Prevent body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = ""
    }
    return () => { document.body.style.overflow = "" }
  }, [isOpen])

  const handlePhoneSubmit = useCallback(async (phoneNumber: string) => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneNumber }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || "خطا در ارسال کد")
      setPhone(phoneNumber)
      setResendAfter(data.resendAfter || 60)
      setExpiresIn(data.expiresIn || 120)
      setStep("otp")
    } catch (err: any) {
      setError(err.message || "خطا در ارتباط با سرور")
    } finally { setIsLoading(false) }
  }, [])

  const handleVerify = useCallback(async (code: string) => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || "کد نامعتبر است")

      if (data.token) {
        await fetch("/api/auth/set-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: data.token }),
        })
      }

      setStep("success")
      setTimeout(() => {
        onClose()
        router.refresh()
        if (onSuccess) onSuccess()
      }, 1200)
    } catch (err: any) {
      setError(err.message || "خطا در تایید کد")
    } finally { setIsLoading(false) }
  }, [phone, router, onClose, onSuccess])

  const handleResend = useCallback(async () => {
    setIsResending(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || "خطا در ارسال مجدد")
    } catch (err: any) {
      setError(err.message || "خطا در ارتباط با سرور")
    } finally { setIsResending(false) }
  }, [phone])

  const handleBack = useCallback(() => {
    setStep("phone")
    setError(null)
  }, [])

  if (!isOpen) return null

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === overlayRef.current) onClose() }}
      style={{ animation: "fadeIn 0.2s ease" }}
    >
      <div
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
        style={{ animation: "scaleIn 0.25s ease" }}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 left-4 z-10 w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition-all"
          aria-label="بستن"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>

        {/* Top brand bar */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-700 px-6 pt-8 pb-6 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white/15 backdrop-blur-sm mb-3">
            <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z" />
            </svg>
          </div>
          <h2 className="text-lg font-bold text-white">آتیکو مارکت</h2>
          <p className="text-indigo-200 text-sm mt-0.5">برای ادامه، وارد شوید یا ثبت‌نام کنید</p>
        </div>

        {/* Form content */}
        <div className="px-6 py-6">
          {step === "phone" && (
            <PhoneStep
              onPhoneSubmit={handlePhoneSubmit}
              isLoading={isLoading}
              error={error}
            />
          )}
          {step === "otp" && (
            <OtpStep
              phone={phone}
              onVerify={handleVerify}
              onResend={handleResend}
              onBack={handleBack}
              isLoading={isLoading}
              isResending={isResending}
              error={error}
              resendAfter={resendAfter}
              expiresIn={expiresIn}
            />
          )}
          {step === "success" && (
            <div className="flex flex-col items-center justify-center py-8 animate-fade-in-top">
              <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mb-3">
                <svg className="w-7 h-7 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="text-base font-bold text-slate-900 mb-1">ورود موفق</p>
              <p className="text-sm text-slate-500">در حال انتقال...</p>
            </div>
          )}
        </div>
      </div>

      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from { opacity: 0; transform: scale(0.95) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  )
}

export default LoginModal