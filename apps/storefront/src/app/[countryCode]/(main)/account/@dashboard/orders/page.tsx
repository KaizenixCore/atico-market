import { Metadata } from "next"

import OrderOverview from "@modules/account/components/order-overview"
import { notFound } from "next/navigation"
import { listOrders } from "@lib/data/orders"
import Divider from "@modules/common/components/divider"
import TransferRequestForm from "@modules/account/components/transfer-request-form"

export const metadata: Metadata = {
  title: "سفارش‌های من | آتیکو مارکت",
  description: "مشاهده و پیگیری سفارش‌های قبلی شما در آتیکو مارکت.",
}

export default async function Orders() {
  const orders = (await listOrders().catch(() => [])) || []

  return (
    <div className="w-full" data-testid="orders-page-wrapper">
      <div className="mb-8 flex flex-col gap-y-4">
        <h1 className="text-2xl font-bold text-slate-900">سفارش‌های من</h1>
        <p className="text-sm text-slate-500">
          سفارش‌های قبلی خود را مشاهده و وضعیت آن‌ها را پیگیری کنید.
        </p>
      </div>
      <div>
        <OrderOverview orders={orders} />
      </div>
    </div>
  )
}
