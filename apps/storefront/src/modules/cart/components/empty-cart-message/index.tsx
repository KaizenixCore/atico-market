"use client"

import { Heading, Text } from "@modules/common/components/ui"

import InteractiveLink from "@modules/common/components/interactive-link"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const EmptyCartMessage = () => {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-4" data-testid="empty-cart-message">
      {/* Empty cart SVG icon */}
      <svg
        className="mb-6 h-32 w-32 text-slate-200"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={0.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
        />
      </svg>

      <h1 className="text-2xl font-bold text-slate-900">سبد خرید خالی است</h1>
      <p className="mt-2 max-w-md text-center text-sm text-slate-500">
        شما هیچ کالایی در سبد خرید خود ندارید. برای شروع، از لینک زیر محصولات ما را مشاهده کنید.
      </p>
      <div className="mt-8">
        <LocalizedClientLink
          href="/store"
          className="inline-flex h-12 items-center justify-center rounded-2xl bg-slate-900 px-8 text-sm font-bold text-white shadow-lg shadow-slate-900/20 transition hover:bg-orange-600 hover:shadow-orange-600/20"
        >
          مشاهده محصولات
        </LocalizedClientLink>
      </div>
    </div>
  )
}

export default EmptyCartMessage