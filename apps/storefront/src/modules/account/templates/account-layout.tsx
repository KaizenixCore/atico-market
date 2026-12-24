import React from "react"

import AccountNav from "../components/account-nav"
import { HttpTypes } from "@medusajs/types"

interface AccountLayoutProps {
  customer: HttpTypes.StoreCustomer | null
  children: React.ReactNode
}

const AccountLayout: React.FC<AccountLayoutProps> = ({
  customer,
  children,
}) => {
  return (
    <div className="flex-1 py-6 sm:py-8" data-testid="account-page">
      <div className="content-container h-full max-w-7xl mx-auto">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
          {/* سایدبار - فقط دسکتاپ */}
          <aside className="hidden lg:block">
            {customer && <AccountNav customer={customer} />}
          </aside>

          {/* محتوای اصلی */}
          <main className="min-h-[600px]">{children}</main>
        </div>

        {/* بخش پشتیبانی */}
        <div className="mt-8 rounded-2xl border border-gray-100 bg-gradient-to-br from-orange-50 to-amber-50 p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900">سوالی دارید؟</h3>
              <p className="text-sm text-slate-600">
                پاسخ سوالات متداول خود را در صفحه پشتیبانی آتیکو پیدا کنید.
              </p>
            </div>
            <a
              href="/customer-service"
              className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition-all hover:bg-orange-600 hover:shadow-orange-500/30"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M21 15C21 15.5304 20.7893 16.0391 20.4142 16.4142C20.0391 16.7893 19.5304 17 19 17H7L3 21V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H19C19.5304 3 20.0391 3.21071 20.4142 3.58579C20.7893 3.96086 21 4.46957 21 5V15Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              پشتیبانی آتیکو
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AccountLayout