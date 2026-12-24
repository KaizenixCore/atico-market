/** خطاهای مورد انتظار که نباید console.error شوند */
const EXPECTED_ERRORS = [
  "سفارش مورد نظر یافت نشد",
  "not found",
  "do not exist",
  "not published",
  "archived",
  "404",
]

function isExpectedError(msg: string): boolean {
  if (!msg) return false
  return EXPECTED_ERRORS.some((e) => msg.toLowerCase().includes(e.toLowerCase()))
}

type MedusaError = {
  response?: {
    data: { message?: string } | string
    status: number
    headers: unknown
  }
  request?: unknown
  message?: string
  config?: { url: string; baseURL: string }
}

export default function medusaError(error: unknown): never {
  const err = error as MedusaError

  // Extract message from all possible sources
  const msg =
    err?.message ||
    (typeof err?.response?.data === "object" && err?.response?.data !== null
      ? (err.response.data as { message?: string }).message || ""
      : typeof err?.response?.data === "string"
        ? err.response.data
        : "")

  // Log full error details in dev for debugging
  if (process.env.NODE_ENV === "development") {
    const endpoint = err.config?.url ? `${err.config?.baseURL || ""}${err.config.url}` : "unknown"
    console.error("[medusa-error] Full error:", {
      endpoint,
      status: err.response?.status,
      responseData: err.response?.data,
      message: msg,
      type: (err.response?.data as any)?.type,
      code: (err.response?.data as any)?.code,
    })
  }

  // اگر خطای مورد انتظار است، بدون console.error مستقیم throw کن
  if (isExpectedError(msg)) {
    throw new Error(msg)
  }

  if (err.response) {
    const u = new URL(err.config?.url ?? "", err.config?.baseURL ?? "")
    console.warn("[medusa] Resource:", u.toString())
    console.warn("[medusa] Response data:", err.response.data)
    console.warn("[medusa] Status code:", err.response.status)

    const data = err.response.data
    const message =
      typeof data === "object" && data !== null
        ? data.message || String(data)
        : data

    const errorMessage = message.charAt(0).toUpperCase() + message.slice(1) + "."
    throw new Error(errorMessage)
  } else if (err.request) {
    console.warn("[medusa] No response received:", err.request)
    throw new Error("خطا در برقراری ارتباط با سرور. لطفاً اتصال اینترنت خود را بررسی کنید.")
  } else {
    console.warn("[medusa] Request error:", msg)
    if (msg.includes("do not exist") || msg.includes("not published") || msg.includes("not found")) {
      throw new Error("این گزینه در سیستم فروش فعال نیست یا محصول منتشر نشده است.")
    }
    throw new Error("خطا در ارسال درخواست. لطفاً دوباره تلاش کنید.")
  }
}