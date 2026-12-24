"use client"

import { BOTTOM_LEGAL_LINKS, type FooterLinkEntry } from "./footer-data"

/**
 * بخش ۶ — نوار پایانی.
 * - کپی‌رایت و لینک‌های حقوقی (با جداکننده |).
 * G44.1 — دکمهٔ «بازگشت به بالا» از اینجا حذف شد؛ تنها دکمهٔ پرش به بالا در
 * کل سایت، نسخهٔ سراسری scroll-to-top است (یک «بازگشت به بالا» در کل سایت).
 */
export default function FooterBottomBar({
  copyrightText,
  legalLinks,
}: {
  copyrightText: string
  legalLinks?: FooterLinkEntry[] // G23 — از footer_links_json.footer_legal_links
}) {
  // G23 — لیست داینامیک در اولویت؛ در نبود مقدار، لیست هاردکد fallback میماند.
  const links = legalLinks && legalLinks.length > 0 ? legalLinks : BOTTOM_LEGAL_LINKS
  return (
    <div className="border-t border-white/[0.06] bg-[#080d18]">
      <div className="content-container flex flex-col items-center gap-4 py-4 md:flex-row md:justify-between">
        {/* متن کپی‌رایت + لینک‌های حقوقی */}
        <div className="flex flex-col items-center gap-2 text-center md:flex-row md:gap-0">
          <p className="text-[11px] text-gray-500 md:text-xs">{copyrightText}</p>

          {/* لینک‌های حقوقی با جداکننده | */}
          <div className="flex items-center gap-1.5 md:mr-4">
            {links.map((link, idx) => (
              <span key={idx} className="flex items-center gap-1.5">
                {idx > 0 && (
                  <span className="text-gray-600" aria-hidden="true">
                    |
                  </span>
                )}
                <a
                  href={link.href}
                  className="text-[11px] text-gray-400 transition-colors duration-200 hover:text-[#f47b20] focus-visible:outline-none focus-visible:text-[#f47b20] md:text-xs"
                >
                  {link.label}
                </a>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
