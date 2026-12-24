"use client"

import React, { useState, useEffect } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { useLoginModal } from "@lib/context/login-modal-context"
import { Locale } from "@lib/data/locales"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import * as AccordionPrimitive from "@radix-ui/react-accordion"
import { ShoppingCart, User, LogOut, Phone, Instagram, MessageCircle, Linkedin } from "lucide-react"
import CategoryAccordionItem from "@modules/layout/components/category-accordion-item"
import { getTopLevelCategories, CategoryNode } from "@lib/util/categories"
import { toPersianDigits } from "@lib/util/fa-num"
import { resolveMediaUrl } from "@lib/public-urls"
import { TrustIcon } from "@lib/util/header-icons"
import {
  FALLBACK_HEADER_NAV,
  FALLBACK_HEADER_TRUST_BAR,
  sanitizeHeaderLinkList,
  sanitizeHeaderTrustItems,
} from "@lib/constants/header-data"
import type { SideMenuSettings } from "./side-menu-settings"

type SideMenuProps = {
  regions: HttpTypes.StoreRegion[] | null
  locales: Locale[] | null
  currentLocale: string | null
  categories?: HttpTypes.StoreProductCategory[]
  customer?: HttpTypes.StoreCustomer | null
  /**
   * G25 — فقط زیرمجموعهٔ حداقلی و تایپ‌شده (نه کل آبجکت siteSettings):
   * کدهای HTML خام نمادهای اعتماد نباید وارد گراف کلاینت/payload شوند.
   * ر.ک. side-menu-settings.ts
   */
  siteSettings?: SideMenuSettings | null
}

const Tabs = TabsPrimitive.Root
const TabsList = TabsPrimitive.List
const TabsTrigger = TabsPrimitive.Trigger
const TabsContent = TabsPrimitive.Content
const Accordion = AccordionPrimitive.Root

export default function SideMenu({ regions, locales, currentLocale, categories, customer, siteSettings }: SideMenuProps) {
  const [isOpen, setIsOpen] = useState(false)
  const { openLoginModal } = useLoginModal()

  const open = () => setIsOpen(true)
  const close = () => setIsOpen(false)

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : ""
    return () => { document.body.style.overflow = "" }
  }, [isOpen])

  useEffect(() => {
    const handler = () => open()
    window.addEventListener("open-side-menu", handler)
    return () => window.removeEventListener("open-side-menu", handler)
  }, [])

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/set-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "" }),
      })
    } catch {}
    window.location.href = "/"
  }

  // G18 — پسپردازش درخت دسته از هلپر مشترک (همین ترتیب/فیلتر دسکتاپ و موبایل)
  const parentCategories = getTopLevelCategories(categories as CategoryNode[])

  // G21 — شمارهٔ تماس و شبکه‌های اجتماعی از همان فیلدهای site_setting
  // (footer_phone / footer_instagram / footer_telegram / footer_whatsapp).
  // مقادیر زیر فقط fallback زمان خالی‌بودن DB هستند، نه مقدار اصلی.
  const phoneRaw = siteSettings?.footer_phone?.trim() || "09134967390"
  const instagramHref = siteSettings?.footer_instagram?.trim() || "#"
  const telegramHref = siteSettings?.footer_telegram?.trim() || "#"
  const whatsappHref = siteSettings?.footer_whatsapp?.trim() || "#"
  // G23 — لینکدین: فقط اگر مقدار داشته باشد رندر میشود (بدون لینک مرده "#")
  const linkedinHref = siteSettings?.footer_linkedin?.trim() || ""

  // G24 — منوی موبایل هم مثل دسکتاپ از header_nav_json / header_trust_bar_json
  // می‌خواند (fallback = همان لینک‌های امروز). نوار تراست به‌صورت نوار افقی زیر
  // جستجو، لینک‌های اصلی در تب «منو» و لینک‌های نوار بالا در بخش «اطلاعات».
  const rawNavJson = siteSettings?.header_nav_json
  const rawNav: Record<string, unknown> =
    rawNavJson && typeof rawNavJson === "object" ? rawNavJson : {}
  const parsedTopLinks = sanitizeHeaderLinkList(rawNav.top_links)
  const topLinks = parsedTopLinks.length > 0 ? parsedTopLinks : FALLBACK_HEADER_NAV.top_links
  const parsedMainLinks = sanitizeHeaderLinkList(rawNav.main_links)
  const mainLinks = parsedMainLinks.length > 0 ? parsedMainLinks : FALLBACK_HEADER_NAV.main_links
  const parsedTrustItems = sanitizeHeaderTrustItems(siteSettings?.header_trust_bar_json?.items)
  const trustItems = parsedTrustItems.length > 0 ? parsedTrustItems : FALLBACK_HEADER_TRUST_BAR

  return (
    <div className="relative">
      <button
        onClick={open}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white shadow-sm text-slate-700 transition-all duration-200 hover:border-[#f47b20]/40 hover:bg-orange-50 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#f47b20]"
        aria-label="منو"
        aria-expanded={isOpen}
        data-mobile-menu-trigger
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[200]">
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={close}
            />

            <motion.div
              key="panel"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="absolute top-0 right-0 h-dvh w-full max-w-sm bg-white shadow-2xl flex flex-col overflow-hidden"
              dir="rtl"
              style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 shrink-0 bg-white/95 backdrop-blur">
                <LocalizedClientLink href="/" onClick={close} className="flex items-center gap-2.5">
                  {resolveMediaUrl(siteSettings?.logo_mobile_url) || resolveMediaUrl(siteSettings?.logo_desktop_url) ? (
                    <img
                      src={`${resolveMediaUrl(siteSettings?.logo_mobile_url) || resolveMediaUrl(siteSettings?.logo_desktop_url)}?v=${siteSettings?.updated_at || ''}`}
                      alt={siteSettings?.site_title || 'لوگو'}
                      className="h-9 w-auto object-contain"
                    />
                  ) : (
                    <>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-red-500 to-rose-600 text-base font-black text-white shadow-md">A</div>
                      <div>
                        <p className="text-sm font-black text-slate-900">آتیکو مارکت</p>
                        <p className="text-[9px] font-medium text-slate-400">فروشگاه اینترنتی هوشمند</p>
                      </div>
                    </>
                  )}
                </LocalizedClientLink>
                <button onClick={close} className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition-colors" aria-label="بستن منو">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              {/* Search Box */}
              <div className="shrink-0 p-4 bg-white border-b border-slate-100">
                <div className="flex h-11 items-center rounded-2xl border-2 border-slate-200 bg-slate-50 px-3">
                  <svg className="w-4 h-4 text-slate-400 ml-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                  <input type="text" placeholder="جستجوی محصول..." className="flex-1 h-full bg-transparent text-sm outline-none placeholder:text-slate-400" />
                </div>
              </div>

              {/* Trust Bar (G24 — from header_trust_bar_json; fallback = 3 hardcoded) */}
              {trustItems.length > 0 && (
                <div className="shrink-0 px-4 py-2.5 bg-orange-50/60 border-b border-orange-100">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    {trustItems.map((item, index) => (
                      <span key={`trust-${index}`} className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                        <TrustIcon name={item.icon} className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Tabs */}
              <Tabs defaultValue="categories" className="flex flex-col flex-1 min-h-0">
                <div className="shrink-0 px-4 py-3 bg-slate-50 border-b border-slate-200">
                  <TabsList className="flex gap-1.5 p-1 bg-slate-200/50 rounded-xl">
                    <TabsTrigger value="categories" className="flex-1 py-2 px-4 text-sm font-medium rounded-lg transition-all duration-200 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm data-[state=inactive]:bg-transparent data-[state=inactive]:text-slate-400">
                      دسته‌بندی‌ها
                    </TabsTrigger>
                    <TabsTrigger value="menu" className="flex-1 py-2 px-4 text-sm font-medium rounded-lg transition-all duration-200 data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm data-[state=inactive]:bg-transparent data-[state=inactive]:text-slate-400">
                      منو
                    </TabsTrigger>
                  </TabsList>
                </div>

                <div className="flex-1 overflow-y-auto min-h-0">
                  <TabsContent value="categories">
                    <Accordion type="single" collapsible className="divide-y divide-slate-100">
                      {parentCategories.length > 0 ? (
                        parentCategories.map((cat: any) => (
                          <CategoryAccordionItem key={cat.id} category={cat} onNavigate={close} />
                        ))
                      ) : (
                        <div className="px-4 py-12 text-center text-slate-400">
                          <p className="text-sm">دسته‌بندی‌ای موجود نیست</p>
                        </div>
                      )}
                    </Accordion>
                  </TabsContent>

                  <TabsContent value="menu">
                    {/* All menu items in a single flow with dir="rtl" */}
                    <div className="px-4 py-2">
                      <LocalizedClientLink href="/store" dir="rtl" onClick={close} className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">
                        <ShoppingCart className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>همه محصولات</span>
                      </LocalizedClientLink>
                      {customer && (
                        <LocalizedClientLink href="/cart" dir="rtl" onClick={close} className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">
                          <ShoppingCart className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>سبد خرید</span>
                        </LocalizedClientLink>
                      )}
                    </div>

                    {/* G24 — منوی اصلی از header_nav_json (fallback: ۶ لینک ثابت) */}
                    <div className="px-4 py-2 border-t border-slate-100">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 text-right">منوی اصلی</p>
                      {mainLinks.map((link, index) => (
                        <LocalizedClientLink key={`main-${index}`} href={link.href} dir="rtl" onClick={close} className="block px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors text-right">
                          {link.label}
                        </LocalizedClientLink>
                      ))}
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 text-right">حساب کاربری</p>
                      {customer ? (
                        <div className="space-y-1">
                          <div className="flex flex-row items-center gap-3 rounded-xl bg-orange-50 px-4 py-3 mb-2 text-right" dir="rtl">
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500 text-xs font-bold text-white shrink-0">
                              {(customer.first_name?.[0] || customer.email?.[0] || "?").toUpperCase()}
                            </div>
                            <div className="flex flex-col text-right">
                              <p className="text-sm font-bold text-slate-800">{customer.first_name || customer.email}</p>
                              <p className="text-[10px] text-slate-500">حساب کاربری شما</p>
                            </div>
                          </div>
                          <LocalizedClientLink href="/account/orders" dir="rtl" onClick={close} className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition-colors">
                            <svg className="w-4 h-4 text-slate-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>
                            <span>سفارش‌های من</span>
                          </LocalizedClientLink>
                          <button onClick={handleLogout} dir="rtl" className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-red-500 hover:bg-red-50 transition-colors w-full">
                            <LogOut className="w-4 h-4 text-red-400 shrink-0" />
                            <span>خروج از حساب</span>
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => { close(); openLoginModal() }} className="flex flex-row items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600 transition-colors w-full">
                          <User className="w-4 h-4 shrink-0" />
                          <span>ورود / ثبت‌نام</span>
                        </button>
                      )}
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 text-right">اطلاعات</p>
                      {topLinks.map((link, index) => (
                        <LocalizedClientLink key={`tl-${index}`} href={link.href} dir="rtl" onClick={close} className="block px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors text-right">
                          {link.label}
                        </LocalizedClientLink>
                      ))}
                    </div>
                  </TabsContent>
                </div>
              </Tabs>

              {/* Sticky Footer */}
              <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}>
                <div className="flex items-center justify-between">
                  <a href={`tel:${phoneRaw}`} className="flex flex-row items-center gap-2 text-xs font-medium text-slate-500 hover:text-orange-600 transition-colors" dir="rtl">
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-medium">{toPersianDigits(phoneRaw)}</span>
                  </a>
                  <div className="flex items-center gap-1.5">
                    <a href={instagramHref} target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-400 hover:bg-orange-100 hover:text-orange-500 transition-colors" aria-label="اینستاگرام"><Instagram className="w-4 h-4" /></a>
                    <a href={telegramHref} target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-400 hover:bg-orange-100 hover:text-orange-500 transition-colors" aria-label="تلگرام">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13" /><path d="M22 2L15 22l-4-9-9-4 20-7z" /></svg>
                    </a>
                    <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-400 hover:bg-orange-100 hover:text-orange-500 transition-colors" aria-label="واتساپ"><MessageCircle className="w-4 h-4" /></a>
                    {linkedinHref && (
                      <a href={linkedinHref} target="_blank" rel="noopener noreferrer" className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-400 hover:bg-orange-100 hover:text-orange-500 transition-colors" aria-label="لینکدین"><Linkedin className="w-4 h-4" /></a>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}