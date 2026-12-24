/**
 * لینک‌های اصلی نویگیشن هدر
 *
 * این لیست قرار است در فاز پنل مدیریت از طریق API/دیتابیس پر شود.
 * فعلاً hardcoded است تا معماری آماده تغییر باشد.
 */
export type MainNavLink = {
  label: string
  href: string
  icon?: React.ReactNode
}

export const MAIN_NAV_LINKS: MainNavLink[] = [
  { label: "خانه", href: "/" },
  { label: "فروشگاه", href: "/store" },
  { label: "وبلاگ", href: "/blog" },
  { label: "درباره ما", href: "/about" },
  { label: "تماس با ما", href: "/contact" },
  { label: "پشتیبانی", href: "/faq" },
]