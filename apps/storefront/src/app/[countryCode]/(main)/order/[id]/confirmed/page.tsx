import { retrieveOrder } from "@lib/data/orders"
import OrderCompletedTemplate from "@modules/order/templates/order-completed-template"
import { Metadata } from "next"

type Props = {
  params: Promise<{ id: string }>
}
export const metadata: Metadata = {
  title: "تأیید سفارش",
  description: "سفارش شما با موفقیت ثبت شد",
}

export default async function OrderConfirmedPage(props: Props) {
  const params = await props.params
  let order

  try {
    order = await retrieveOrder(params.id)
  } catch (err) {
    // خطاهای شبکه یا fetch failed → پیام فارسی
    const message = err instanceof Error ? err.message : ""
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center" dir="rtl">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-8 shadow-sm">
          <svg className="w-16 h-16 text-amber-500 mx-auto mb-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <h1 className="text-xl font-bold text-amber-900 mb-2">
            سفارش شما با موفقیت ثبت شد
          </h1>
          <p className="text-amber-700 leading-7">
            {message || "دریافت جزئیات سفارش موقتاً با مشکل مواجه شد. لطفاً چند لحظه بعد صفحه را رفرش کنید یا از بخش پیگیری سفارش استفاده کنید."}
          </p>
          <p className="text-sm text-amber-600 mt-4">
            شناسه سفارش: {params.id}
          </p>
          <div className="mt-6 flex gap-3 justify-center">
            <a
              href={`/account/orders`}
              className="rounded-xl bg-amber-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-amber-700"
            >
              پیگیری سفارش‌ها
            </a>
            <a
              href="/"
              className="rounded-xl border border-amber-300 bg-white px-6 py-3 text-sm font-bold text-amber-700 transition hover:bg-amber-50"
            >
              بازگشت به فروشگاه
            </a>
          </div>
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center" dir="rtl">
        <div className="max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          <svg className="w-16 h-16 text-gray-300 mx-auto mb-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <h1 className="text-xl font-bold text-gray-900 mb-2">
            سفارش یافت نشد
          </h1>
          <p className="text-gray-600 leading-7">
            سفارشی با این شناسه یافت نشد. ممکن است سفارش هنوز ثبت نشده باشد یا لینک اشتباه باشد.
          </p>
          <a
            href="/"
            className="mt-6 inline-block rounded-xl bg-orange-500 px-6 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
          >
            بازگشت به فروشگاه
          </a>
        </div>
      </div>
    )
  }

  return <OrderCompletedTemplate order={order} />
}
