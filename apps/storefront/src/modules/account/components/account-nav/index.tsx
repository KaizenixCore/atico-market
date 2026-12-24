"use client"

import { useParams, usePathname } from "next/navigation"

import { signout } from "@lib/data/customer"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const AccountNav = ({
  customer,
}: {
  customer: HttpTypes.StoreCustomer | null
}) => {
  const route = usePathname()
  const { countryCode } = useParams() as { countryCode: string }

  const firstName = customer?.first_name || ""
  const lastName = customer?.last_name || ""
  const fullName = `${firstName} ${lastName}`.trim()
  const initial = firstName?.charAt(0)?.toUpperCase() || "U"
  const email = customer?.email || ""

  const handleLogout = async () => {
    await signout(countryCode)
  }

  const isActive = (href: string) => {
    // حذف countryCode از route برای مقایسه
    const path = route.split(countryCode)[1] || route
    if (href === "/account" && path === "/account") return true
    if (href !== "/account" && path?.startsWith(href)) return true
    return false
  }

  // آیتم‌های منو برای موبایل (تب‌های افقی)
  const mobileMenuItems = [
    { label: "پیشخوان", href: "/account" },
    { label: "سفارش‌ها", href: "/account/orders" },
    { label: "آدرس‌ها", href: "/account/addresses" },
    { label: "حساب", href: "/account/profile" },
  ]

  return (
    <div>
      {/* ===== موبایل ===== */}
      <div className="lg:hidden">
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-orange-50 to-amber-50 p-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 via-red-500 to-rose-600 text-lg font-black text-white shadow-md">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">
              {fullName || "کاربر"}
            </p>
            <p className="truncate text-xs text-slate-500" dir="ltr">
              {email}
            </p>
          </div>
        </div>

        {/* تب‌های افقی */}
        <div className="mb-6 flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
          {mobileMenuItems.map((item) => (
            <LocalizedClientLink
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition-all ${
                isActive(item.href)
                  ? "bg-orange-500 text-white shadow-md shadow-orange-500/20"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </LocalizedClientLink>
          ))}
        </div>
      </div>

      {/* ===== دسکتاپ ===== */}
      <div className="hidden lg:block">
        <div className="sticky top-24 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          {/* پروفایل کاربر */}
          <div className="flex flex-col items-center border-b border-gray-100 pb-5 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 via-red-500 to-rose-600 text-2xl font-black text-white shadow-lg shadow-orange-500/20">
              {initial}
            </span>
            <h3 className="mt-3 text-base font-bold text-slate-900">
              {fullName || "کاربر"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500" dir="ltr">
              {email}
            </p>
          </div>

          {/* آیتم‌های منو */}
          <nav className="mt-4 space-y-1">
            <SidebarItem
              href="/account"
              isActive={isActive("/account")}
              label="پیشخوان"
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M4 13H10V4H4V13ZM4 20H10V15H4V20ZM13 20H19V11H13V20ZM13 4V9H19V4H13Z" fill="currentColor" />
                </svg>
              }
            />
            <SidebarItem
              href="/account/orders"
              isActive={isActive("/account/orders")}
              label="سفارش‌هایم"
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M16 4H18C18.5304 4 19.0391 4.21071 19.4142 4.58579C19.7893 4.96086 20 5.46957 20 6V20C20 20.5304 19.7893 21.0391 19.4142 21.4142C19.0391 21.7893 18.5304 22 18 22H6C5.46957 22 4.96086 21.7893 4.58579 21.4142C4.21071 21.0391 4 20.5304 4 20V6C4 5.46957 4.21071 4.96086 4.58579 4.58579C4.96086 4.21071 5.46957 4 6 4H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M15 2H9C8.44772 2 8 2.44772 8 3V5C8 5.55228 8.44772 6 9 6H15C15.5523 6 16 5.55228 16 5V3C16 2.44772 15.5523 2 15 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M8 12H16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M8 16H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              }
            />
            <SidebarItem
              href="/account/addresses"
              isActive={isActive("/account/addresses")}
              label="آدرس‌هایم"
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2ZM12 11.5C10.62 11.5 9.5 10.38 9.5 9C9.5 7.62 10.62 6.5 12 6.5C13.38 6.5 14.5 7.62 14.5 9C14.5 10.38 13.38 11.5 12 11.5Z" fill="currentColor" />
                </svg>
              }
            />
            <SidebarItem
              href="/account/profile"
              isActive={isActive("/account/profile")}
              label="اطلاعات حساب"
              icon={
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12ZM12 14C9.33 14 4 15.34 4 18V20H20V18C20 15.34 14.67 14 12 14Z" fill="currentColor" />
                </svg>
              }
            />
          </nav>

          {/* دکمه خروج */}
          <div className="mt-4 border-t border-gray-100 pt-4">
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 transition-all hover:bg-red-50"
              data-testid="logout-button"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-500">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M9 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M16 17L21 12L16 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </span>
              <span>خروج از حساب</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

type SidebarItemProps = {
  href: string
  isActive: boolean
  label: string
  icon: React.ReactNode
}

const SidebarItem = ({ href, isActive, label, icon }: SidebarItemProps) => {
  return (
    <LocalizedClientLink
      href={href}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
        isActive
          ? "border-r-2 border-orange-500 bg-orange-50 text-orange-600"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
          isActive ? "bg-orange-100 text-orange-600" : "bg-slate-100 text-slate-500"
        }`}
      >
        {icon}
      </span>
      <span>{label}</span>
    </LocalizedClientLink>
  )
}

export default AccountNav