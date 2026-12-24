import "server-only"
import { cookies as nextCookies } from "next/headers"

export const getAuthHeaders = async (): Promise<
  Record<string, string>
> => {
  try {
    const cookies = await nextCookies()
    const token = cookies.get("_medusa_jwt")?.value

    if (!token) {
      return {}
    }

    return { Authorization: `Bearer ${token}` }
  } catch {
    return {}
  }
}

export const getCacheTag = async (tag: string): Promise<string> => {
  try {
    const cookies = await nextCookies()
    const cacheId = cookies.get("_medusa_cache_id")?.value

    if (!cacheId) {
      return ""
    }

    return `${tag}-${cacheId}`
  } catch {
    return ""
  }
}

export const getCacheOptions = async (
  tag: string
): Promise<{ tags: string[] } | Record<string, never>> => {
  if (typeof window !== "undefined") {
    return {}
  }

  const cacheTag = await getCacheTag(tag)

  if (!cacheTag) {
    return {}
  }

  return { tags: [`${cacheTag}`] }
}

export const setAuthToken = async (token: string) => {
  const cookies = await nextCookies()
  // G53b — کوکی احراز هویت: Secure + HttpOnly + SameSite=Strict.
  // Strict چون توکن یک credential است و نیازی نیست از مبدأ بیرونی در
  // redirectهای top-level فرستاده شود (بازگشت از درگاه روی صفحهٔ
  // zarinpal-result است که خودش توکن نمی‌خواهد و ناوبری بعدی same-site است).
  cookies.set("_medusa_jwt", token, {
    maxAge: 60 * 60 * 24 * 7,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  })
}

export const removeAuthToken = async () => {
  const cookies = await nextCookies()
  // پاک‌سازی با همان پرچم‌های set (G53b).
  cookies.set("_medusa_jwt", "", {
    maxAge: -1,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  })
}

export const getCartId = async () => {
  const cookies = await nextCookies()
  return cookies.get("_medusa_cart_id")?.value
}

export const setCartId = async (cartId: string) => {
  const cookies = await nextCookies()
  // G53b — Secure + HttpOnly. عمداً SameSite=Lax (نه Strict): درگاه زرین‌پال
  // کاربر را با یک redirect بین‌سایتی به /checkout/zarinpal-result برمی‌گرداند و
  // همان درخواست اول باید سبد را داشته باشد. حذف Strict اینجا ریسک CSRF روی سبد
  // (نه روی هویت/پرداخت) دارد که با همین Lax و نبود endpoint تغییر سبد از بیرون
  // پوشش داده شده است.
  cookies.set("_medusa_cart_id", cartId, {
    maxAge: 60 * 60 * 24 * 7,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  })
}

export const removeCartId = async () => {
  const cookies = await nextCookies()
  // پاک‌سازی با همان پرچم‌های set (G53b).
  cookies.set("_medusa_cart_id", "", {
    maxAge: -1,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  })
}
