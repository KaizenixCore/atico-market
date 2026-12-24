"use client"

import React, { useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ShoppingBag,
  Printer,
  AlertTriangle,
  RefreshCw,
} from "lucide-react"

// ─── Props ──────────────────────────────────────────────────────────────

interface ZarinpalResultClientProps {
  status?: string
  refId?: string
  cardPan?: string
  authority?: string
  error?: string
  orderId?: string
  countryCode: string
}

// ─── Error Messages ──────────────────────────────────────────────────────

const ERROR_MESSAGES: Record<string, { title: string; description: string }> = {
  authority_missing: {
    title: "خطا در دریافت اطلاعات پرداخت",
    description: "کد مرجع پرداخت دریافت نشد. لطفاً با پشتیبانی تماس بگیرید.",
  },
  payment_cancelled: {
    title: "پرداخت لغو شد",
    description: "شما پرداخت را لغو کردید. سفارش شما ثبت نشده است.",
  },
  merchant_not_configured: {
    title: "خطای تنظیمات درگاه",
    description: "درگاه پرداخت به درستی پیکربندی نشده است. لطفاً با پشتیبانی تماس بگیرید.",
  },
  store_config: {
    title: "خطای تنظیمات فروشگاه",
    description: "مشکلی در دریافت تنظیمات فروشگاه به وجود آمد.",
  },
  amount_not_found: {
    title: "خطا در تأیید مبلغ",
    description: "مبلغ سفارش یافت نشد. لطفاً با پشتیبانی تماس بگیرید.",
  },
  verify_request_failed: {
    title: "خطا در تأیید پرداخت",
    description: "متأسفانه تأیید پرداخت با مشکل مواجه شد. لطفاً دوباره تلاش کنید.",
  },
  server_error: {
    title: "خطای سرور",
    description: "خطایی در سرور رخ داد. لطفاً دوباره تلاش کنید.",
  },
  unknown: {
    title: "خطای ناشناخته",
    description: "خطای ناشناخته‌ای رخ داد. لطفاً با پشتیبانی تماس بگیرید.",
  },
}

function getErrorMessage(error: string) {
  return ERROR_MESSAGES[error] || ERROR_MESSAGES.unknown
}

// ─── Client Component ───────────────────────────────────────────────────

export default function ZarinpalResultClient({
  status,
  refId,
  cardPan,
  authority,
  error,
  orderId,
  countryCode,
}: ZarinpalResultClientProps) {
  const router = useRouter()

  const isSuccess = status === "success"
  const isAlreadyVerified = status === "already_verified"
  const isFailed = status === "failed" || !status

  const handlePrint = () => {
    window.print()
  }

  // Clear old cart completely — both client-side and server-side
  useEffect(() => {
    if (!isSuccess && !isAlreadyVerified) return

    // Client-side cleanup
    document.cookie = "_medusa_cart_id=; Max-Age=0; path=/; SameSite=Lax"
    try {
      localStorage.removeItem("_medusa_cart_id")
      sessionStorage.removeItem("_medusa_cart_id")
    } catch {}

    // Server-side cleanup
    fetch("/api/cart/clear", { method: "POST" }).catch(() => {})

    // Force full page redirect to clear ALL Next.js cache
    // This ensures the header cart badge shows 0 immediately
    if (orderId) {
      const timer = setTimeout(() => {
        window.location.href = `/${countryCode}/order/${orderId}/confirmed`
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [isSuccess, isAlreadyVerified, orderId, countryCode])

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-lg">
        {/* ─── Success ─── */}
        {(isSuccess || isAlreadyVerified) && (
          <div className="bg-white rounded-3xl shadow-lg border border-emerald-100 overflow-hidden">
            <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 p-8 text-center">
              <div className="mx-auto w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 className="w-10 h-10 text-white" />
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">
                {isSuccess ? "پرداخت با موفقیت انجام شد" : "پرداخت قبلاً تأیید شده"}
              </h1>
              <p className="text-emerald-100 text-sm">سفارش شما با موفقیت ثبت و پرداخت شد</p>
            </div>
            <div className="p-6 space-y-4">
              {refId && (
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                  <span className="text-sm text-slate-500">کد پیگیری زرین‌پال</span>
                  <span className="text-sm font-bold text-slate-800 font-mono" dir="ltr">{refId}</span>
                </div>
              )}
              {orderId && (
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                  <span className="text-sm text-slate-500">شماره سفارش</span>
                  <span className="text-sm font-bold text-slate-800 font-mono" dir="ltr">{orderId}</span>
                </div>
              )}
              {cardPan && (
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                  <span className="text-sm text-slate-500">شماره کارت</span>
                  <span className="text-sm font-medium text-slate-800 font-mono" dir="ltr">{cardPan}</span>
                </div>
              )}
              <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                <span className="text-sm text-emerald-700 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />وضعیت پرداخت</span>
                <span className="text-sm font-bold text-emerald-700">{isSuccess ? "موفق" : "تأیید شده"}</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button type="button" onClick={() => router.push(orderId ? `/${countryCode}/order/${orderId}/confirmed` : `/${countryCode}/account/orders`)} className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors">
                  <ShoppingBag className="w-4 h-4" />مشاهده سفارش
                </button>
                <button type="button" onClick={handlePrint} className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 bg-white text-slate-700 text-sm font-semibold rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors">
                  <Printer className="w-4 h-4" />پرینت فاکتور
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ─── Failed ─── */}
        {isFailed && (
          <div className="bg-white rounded-3xl shadow-lg border border-red-100 overflow-hidden">
            <div className="bg-gradient-to-br from-red-500 to-red-600 p-8 text-center">
              <div className="mx-auto w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mb-4">
                <XCircle className="w-10 h-10 text-white" />
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">{error === "payment_cancelled" ? "پرداخت لغو شد" : "پرداخت ناموفق"}</h1>
              <p className="text-red-100 text-sm">{error === "payment_cancelled" ? "شما پرداخت را لغو کردید" : "متأسفانه پرداخت شما با مشکل مواجه شد"}</p>
            </div>
            <div className="p-6 space-y-4">
              {(error && error !== "payment_cancelled") && (
                <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-amber-800 mb-0.5">{getErrorMessage(error).title}</p>
                    <p className="text-xs text-amber-700">{getErrorMessage(error).description}</p>
                  </div>
                </div>
              )}
              {authority && (
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                  <span className="text-sm text-slate-500">کد مرجع</span>
                  <span className="text-sm text-slate-600 font-mono truncate max-w-[200px]" dir="ltr">{authority}</span>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <a href={`/${countryCode}/checkout`} className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors">
                  <RefreshCw className="w-4 h-4" />تلاش مجدد
                </a>
                <a href={`/${countryCode}/cart`} className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 bg-white text-slate-700 text-sm font-semibold rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors">
                  <ArrowLeft className="w-4 h-4" />بازگشت به سبد خرید
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}