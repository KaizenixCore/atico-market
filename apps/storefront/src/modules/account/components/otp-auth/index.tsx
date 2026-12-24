"use client"

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import PhoneStep from "./components/phone-step"
import OtpStep from "./components/otp-step"

// ─── Split Screen Layout ─────────────────────────────────────────────────────

const BrandPanel = () => (
  <div className="hidden lg:flex w-1/2 relative overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-900">
    {/* Decorative background elements */}
    <div className="absolute inset-0">
      <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] rounded-full bg-indigo-500/20 blur-3xl" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-purple-500/20 blur-3xl" />
      <div className="absolute top-[40%] right-[20%] w-[30%] h-[30%] rounded-full bg-indigo-400/10 blur-2xl" />
    </div>

    {/* Grid pattern overlay */}
    <div
      className="absolute inset-0 opacity-[0.03]"
      style={{
        backgroundImage: `radial-gradient(circle at 1px 1px, white 1px, transparent 0)`,
        backgroundSize: "24px 24px",
      }}
    />

    {/* Content */}
    <div className="relative z-10 flex flex-col items-center justify-center w-full h-full px-12">
      {/* Logo */}
      <div className="mb-8">
        <div className="w-20 h-20 rounded-2xl bg-white/10 backdrop-blur-sm flex items-center justify-center shadow-2xl">
          <svg
            className="w-10 h-10 text-white"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z"
            />
          </svg>
        </div>
      </div>

      {/* Brand text */}
      <h2 className="text-4xl font-bold text-white mb-3 text-center">
        آتیکو مارکت
      </h2>
      <p className="text-indigo-200 text-base text-center leading-relaxed max-w-sm">
        فروشگاه اینترنتی محصولات با کیفیت
        <br />
        با بهترین قیمت‌ها و ارسال سریع
      </p>

      {/* Features */}
      <div className="mt-12 space-y-4 w-full max-w-xs">
        {[
          {
            icon: (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
            ),
            text: "ورود امن با کد یکبار مصرف",
          },
          {
            icon: (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
            ),
            text: "ثبت‌نام سریع و آسان",
          },
          {
            icon: (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
              </svg>
            ),
            text: "خرید از بهترین برندها",
          },
        ].map((item, i) => (
          <div
            key={i}
            className="flex items-center gap-3 text-white/80 text-sm"
          >
            <span className="shrink-0">{item.icon}</span>
            <span>{item.text}</span>
          </div>
        ))}
      </div>
    </div>
  </div>
)

// ─── Mobile Header ───────────────────────────────────────────────────────────

const MobileBrandHeader = () => (
  <div className="lg:hidden w-full pt-8 pb-6 px-6 text-center">
    <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-700 mb-4 shadow-lg">
      <svg
        className="w-7 h-7 text-white"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z"
        />
      </svg>
    </div>
    <h2 className="text-xl font-bold text-slate-900">آتیکو مارکت</h2>
    <p className="text-sm text-slate-500 mt-1">فروشگاه اینترنتی شما</p>
  </div>
)

// ─── Success / Loading State ─────────────────────────────────────────────────

const SuccessState = () => (
  <div className="flex flex-col items-center justify-center py-12 animate-fade-in-top">
    <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
      <svg
        className="w-8 h-8 text-emerald-500"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    </div>
    <h2 className="text-xl font-bold text-slate-900 mb-1">
      ورود موفقیت‌آمیز
    </h2>
    <p className="text-slate-500 text-sm">
      در حال انتقال به حساب کاربری...
    </p>
  </div>
)

// ─── Main OTP Auth Component ─────────────────────────────────────────────────

type OtpAuthProps = {
  onSuccess?: () => void
  redirectUrl?: string
}

const OtpAuth = ({ onSuccess, redirectUrl }: OtpAuthProps) => {
  const router = useRouter()

  // Steps: "phone" | "otp" | "success"
  const [step, setStep] = useState<"phone" | "otp" | "success">("phone")
  const [phone, setPhone] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resendAfter, setResendAfter] = useState(60)
  const [expiresIn, setExpiresIn] = useState(120)

  const handlePhoneSubmit = useCallback(async (phoneNumber: string) => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phoneNumber }),
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.message || "خطا در ارسال کد تایید")
      }

      setPhone(phoneNumber)
      setResendAfter(data.resendAfter || 60)
      setExpiresIn(data.expiresIn || 120)
      setStep("otp")
    } catch (err: any) {
      setError(err.message || "خطا در ارتباط با سرور")
    } finally {
      setIsLoading(false)
    }
  }, [])

  const handleVerify = useCallback(async (code: string) => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code }),
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.message || "کد تایید نامعتبر است")
      }

      // Store token
      if (data.token) {
        const setCookieRes = await fetch("/api/auth/set-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: data.token }),
        })

        if (!setCookieRes.ok) {
          throw new Error("خطا در ذخیره اطلاعات ورود")
        }
      }

      setStep("success")

      // Redirect after a short delay
      setTimeout(() => {
        if (onSuccess) {
          onSuccess()
        } else if (redirectUrl) {
          router.push(redirectUrl)
        } else {
          router.push("/account")
          router.refresh()
        }
      }, 1500)
    } catch (err: any) {
      setError(err.message || "خطا در تایید کد")
    } finally {
      setIsLoading(false)
    }
  }, [phone, router, onSuccess, redirectUrl])

  const handleResend = useCallback(async () => {
    setIsResending(true)
    setError(null)

    try {
      const response = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.message || "خطا در ارسال مجدد کد")
      }
    } catch (err: any) {
      setError(err.message || "خطا در ارتباط با سرور")
    } finally {
      setIsResending(false)
    }
  }, [phone])

  const handleBack = useCallback(() => {
    setStep("phone")
    setError(null)
  }, [])

  return (
    <div className="flex min-h-screen bg-white">
      {/* Left Panel - Brand (Desktop) */}
      <BrandPanel />

      {/* Right Panel - Auth Form */}
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center px-6 py-8">
        {/* Mobile Header */}
        <MobileBrandHeader />

        {/* Auth Form */}
        <div className="w-full max-w-sm">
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

          {step === "success" && <SuccessState />}
        </div>
      </div>
    </div>
  )
}

export default OtpAuth