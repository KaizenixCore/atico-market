"use server"

import { sdk } from "@lib/config"
import medusaError from "@lib/util/medusa-error"
import { getAuthHeaders, getCacheOptions } from "./cookies"
import { HttpTypes } from "@medusajs/types"

export const retrieveOrder = async (id: string) => {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.client
    .fetch<HttpTypes.StoreOrderResponse>(`/store/orders/${id}`, {
      method: "GET",
      query: {
        fields:
          "id,display_id,status,email,total,subtotal,shipping_total,tax_total,discount_total," +
          "currency_code,created_at,updated_at," +
          "metadata," +
          "*items,*items.variant,*items.variant.product,*items.thumbnail," +
          "*shipping_address,*billing_address,*shipping_methods," +
          "*payment_collections,*payment_collections.payments",
      },
      headers,
      cache: "no-store",
    })
    .then(({ order }) => {
      // If the order has been archived (soft-deleted from admin), treat it as not found
      if (order?.metadata && (order.metadata as any)?.archived === true) {
        return null
      }
      return order
    })
    .catch((err) => {
      const msg = err?.message || ""
      // Check for expected not-found errors (including archived orders from Medusa API)
      if (
        msg?.includes("not found") ||
        msg?.includes("do not exist") ||
        msg?.includes("سفارش مورد نظر یافت نشد") ||
        msg?.includes("archived")
      ) {
        return null
      }
      if (msg?.includes("fetch failed") || msg?.includes("ENOTFOUND") || msg?.includes("ECONNREFUSED")) {
        throw new Error("دریافت جزئیات سفارش موقتاً با مشکل مواجه شد. لطفاً چند لحظه بعد صفحه را رفرش کنید.")
      }
      return medusaError(err)
    })
}

export const listOrders = async (
  limit: number = 10,
  offset: number = 0,
  filters?: Record<string, unknown>
): Promise<HttpTypes.StoreOrder[]> => {
  const headers = {
    ...(await getAuthHeaders()),
  }

  // اگر کاربر auth ندارد، بدون خطا آرایه خالی برگردان
  if (!headers || !(headers as Record<string, string>).Authorization) {
    return []
  }

  // بررسی وجود MEDUSA_BACKEND_URL قبل از fetch
  const backendUrl = process.env.MEDUSA_BACKEND_URL || process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL
  if (!backendUrl) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[listOrders] Missing MEDUSA_BACKEND_URL")
    }
    return []
  }

  return sdk.client
    .fetch<HttpTypes.StoreOrderListResponse>(`/store/orders`, {
      method: "GET",
      query: {
        limit,
        offset,
        order: "-created_at",
        fields:
          "id,display_id,status,email,total,currency_code,created_at," +
          "metadata," +
          "*items,*items.variant,*items.product",
        ...filters,
      },
      headers,
      cache: "no-store",
    })
    .then(({ orders }) => {
      // Filter out archived (soft-deleted from admin) orders
      return (orders || []).filter((o: any) => {
        const meta = o.metadata || {}
        return meta.archived !== true
      })
    })
    .catch((err) => {
      const msg = err?.message || ""
      // فقط در dev با warn (نه error) لاگ کن تا Error Overlay نزند
      if (process.env.NODE_ENV === "development") {
        console.warn("[listOrders] handled fetch failure:", msg)
      }
      // 401/403 یعنی session منقضی شده، بدون خطا برگرد
      if (msg?.includes("Unauthorized") || msg?.includes("401") || msg?.includes("403")) {
        return []
      }
      // fetch failed, ENOTFOUND, ECONNREFUSED: backend در دسترس نیست
      // آرایه خالی برگردان تا dashboard کرش نکند
      return []
    })
}

export const createTransferRequest = async (
  state: {
    success: boolean
    error: string | null
    order: HttpTypes.StoreOrder | null
  },
  formData: FormData
): Promise<{
  success: boolean
  error: string | null
  order: HttpTypes.StoreOrder | null
}> => {
  const id = formData.get("order_id") as string

  if (!id) {
    return { success: false, error: "Order ID is required", order: null }
  }

  const headers = await getAuthHeaders()

  return await sdk.store.order
    .requestTransfer(
      id,
      {},
      {
        fields: "id, email",
      },
      headers
    )
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch((err) => ({ success: false, error: err.message, order: null }))
}

export const acceptTransferRequest = async (id: string, token: string) => {
  const headers = await getAuthHeaders()

  return await sdk.store.order
    .acceptTransfer(id, { token }, {}, headers)
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch((err) => ({ success: false, error: err.message, order: null }))
}

export const declineTransferRequest = async (id: string, token: string) => {
  const headers = await getAuthHeaders()

  return await sdk.store.order
    .declineTransfer(id, { token }, {}, headers)
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch((err) => ({ success: false, error: err.message, order: null }))
}