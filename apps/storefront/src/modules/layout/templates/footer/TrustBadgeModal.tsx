"use client"

import { useEffect, useState } from "react"
import { X } from "lucide-react"
import type { TrustModalItem } from "./footer-trust-data"

/**
 * G25 — لایت‌باکس تصویر نماد اعتماد (تنها کامپوننت client در این بخش).
 *
 * بج‌ها سمت سرور رندر می‌شوند (الزام SSR برای HTML خام). آیتم‌هایی که
 * click="modal" دارند با دکمهٔ <button data-trust-modal="{id}"> رندر
 * می‌شوند؛ این کامپوننت یک شنوددهندهٔ گلوبال به document می‌بندد، id را
 * می‌خند و لایت‌باکس را با تصویر بزرگ (modal_image_url || image_url) و
 * زیرنویس باز می‌کند. بستن: دکمه ×، کلیک روی پس‌زمینه، یا ESC.
 */
export default function TrustBadgeModal({ items }: { items: TrustModalItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    if (!items.length) return
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      const el = target.closest?.("[data-trust-modal]")
      if (el) {
        e.preventDefault()
        const id = el.getAttribute("data-trust-modal")
        if (id) setOpenId(id)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null)
    }
    document.addEventListener("click", onClick)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("click", onClick)
      document.removeEventListener("keydown", onKey)
    }
  }, [items])

  const openItem = items.find((it) => it.id === openId)
  if (!openItem) return null

  const src = openItem.modal_image_url || openItem.image_url || ""

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={openItem.title || "نماد اعتماد"}
      onClick={() => setOpenId(null)}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[85vh] max-w-[90vw]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={openItem.title || "نماد اعتماد"}
          className="max-h-[80vh] max-w-[85vw] object-contain"
          loading="lazy"
        />
        {openItem.modal_caption && (
          <p className="mx-auto mt-2 text-center text-sm text-gray-300">
            {openItem.modal_caption}
          </p>
        )}
        <button
          type="button"
          onClick={() => setOpenId(null)}
          aria-label="بستن"
          className="absolute -top-3 -left-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-[#f47b20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47b20]/60"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}