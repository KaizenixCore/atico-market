"use client"

export default function WishlistButton() {
  return (
    <button
      className="absolute left-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-xl bg-white/80 text-slate-400 opacity-0 shadow backdrop-blur-sm transition-all duration-200 hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100"
      aria-label="افزودن به علاقه‌مندی‌ها"
      onClick={(e) => e.preventDefault()}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  )
}
