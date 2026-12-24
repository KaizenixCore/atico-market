"use client"

import { useEffect, useState } from "react"

/**
 * G50 — مقدار دیبانس‌شده.
 * مقدار ورودی را بعد از `delay` میلی‌ثانیه سکون برمی‌گرداند (پیش‌فرض ۳۰۰ms —
 * قرارداد گام ۲ جستجوی زنده). اولین رندر همیشه همان مقدار اولیه است → بدون
 * hydration mismatch.
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState<T>(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debounced
}

export default useDebouncedValue
