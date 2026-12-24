"use server"

import { sdk } from "@lib/config"
import medusaError from "@lib/util/medusa-error"
import { HttpTypes } from "@medusajs/types"
import { revalidateTag } from "next/cache"
import { redirect } from "next/navigation"
import { cookies } from "next/headers"
import {
  getAuthHeaders,
  getCacheOptions,
  getCacheTag,
  getCartId,
  removeCartId,
  setCartId,
} from "./cookies"
import { getRegion } from "./regions"
import compareAddresses from "@lib/util/compare-addresses"
import { getLocale } from "./locale-actions"

/**
 * Retrieves a cart by its ID. If no ID is provided, it will use the cart ID from the cookies.
 * @param cartId - optional - The ID of the cart to retrieve.
 * @returns The cart object if found, or null if not found.
 */
export async function retrieveCart(cartId?: string, fields?: string) {
  const id = cartId || (await getCartId())
  fields ??=
    "*items,+images,*region,*items.product,*items.product.images,*items.variant,*items.thumbnail,*items.metadata,+items.total,*promotions,+shipping_methods.name,*payment_collection,*payment_collection.payment_sessions"

  if (!id) {
    return null
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  const next = {
    ...(await getCacheOptions("carts")),
  }

  return await sdk.client
    .fetch<HttpTypes.StoreCartResponse>(`/store/carts/${id}`, {
      method: "GET",
      query: {
        fields,
      },
      headers,
      next,
      cache: "force-cache",
    })
    .then(({ cart }: { cart: HttpTypes.StoreCart }) => cart)
    .catch(() => null)
}

export async function getOrSetCart(countryCode: string) {
  const region = await getRegion(countryCode)

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`)
  }

  let cart = await retrieveCart(undefined, "id,region_id")

  const headers = {
    ...(await getAuthHeaders()),
  }

  if (!cart) {
    const locale = await getLocale()
    const cartResp = await sdk.store.cart.create(
      { region_id: region.id, locale: locale || undefined },
      {},
      headers
    )
    cart = cartResp.cart

    await setCartId(cart.id)

    const cartCacheTag = await getCacheTag("carts")
    revalidateTag(cartCacheTag)
  }

  if (cart && cart?.region_id !== region.id) {
    await sdk.store.cart.update(cart.id, { region_id: region.id }, {}, headers)
    const cartCacheTag = await getCacheTag("carts")
    revalidateTag(cartCacheTag)
  }

  return cart
}

export async function updateCart(data: HttpTypes.StoreUpdateCart) {
  const cartId = await getCartId()

  if (!cartId) {
    throw new Error("No existing cart found, please create one before updating")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.store.cart
    .update(cartId, data, {}, headers)
    .then(async ({ cart }: { cart: HttpTypes.StoreCart }) => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)

      const fulfillmentCacheTag = await getCacheTag("fulfillment")
      revalidateTag(fulfillmentCacheTag)

      return cart
    })
    .catch(medusaError)
}

export type AddToCartResult =
  | { ok: true }
  | {
      ok: false
      code: "NOT_AVAILABLE" | "NO_PRICE" | "OUT_OF_STOCK" | "INVALID_VARIANT" | "UNKNOWN"
      message: string
    }

const classifyAddError = (error: any): Exclude<AddToCartResult, { ok: true }> => {
  const msg = (error?.message || error?.response?.data?.message || String(error)) as string
  if (/do not exist|not published|منتشر|publish/i.test(msg))
    return { ok: false, code: "NOT_AVAILABLE", message: "این گزینه در سیستم فروش فعال نیست یا محصول منتشر نشده است." }
  if (/price|قیمت/i.test(msg))
    return { ok: false, code: "NO_PRICE", message: "این محصول در حال حاضر قیمت گذاری نشده است." }
  if (/insufficient|out of stock|inventory|موجودی/i.test(msg))
    return { ok: false, code: "OUT_OF_STOCK", message: "این محصول ناموجود است." }
  if (/variant|واریانت/i.test(msg))
    return { ok: false, code: "INVALID_VARIANT", message: "واریانت انتخاب شده معتبر نیست." }
  return { ok: false, code: "UNKNOWN", message: "افزودن محصول به سبد ناموفق بود. دوباره تلاش کنید." }
}

export async function addToCart({
  variantId,
  quantity,
  countryCode,
  productVariants,
}: {
  variantId: string
  quantity: number
  countryCode: string
  productVariants?: { id: string; product_id?: string }[]
}): Promise<AddToCartResult> {
  if (!variantId) {
    return { ok: false, code: "INVALID_VARIANT", message: "شناسه واریانت ارائه نشده است." }
  }

  if (productVariants && productVariants.length > 0) {
    const variantExists = productVariants.some((v) => v.id === variantId)
    if (!variantExists) {
      return { ok: false, code: "INVALID_VARIANT", message: "واریانت انتخاب شده معتبر نیست. لطفاً صفحه را مجدداً بارگذاری کنید." }
    }
  }

  let cart: HttpTypes.StoreCart | null = null
  try {
    cart = await getOrSetCart(countryCode)
  } catch {
    return { ok: false, code: "UNKNOWN", message: "خطا در ایجاد یا دریافت سبد خرید." }
  }

  if (!cart) {
    return { ok: false, code: "UNKNOWN", message: "خطا در ایجاد یا دریافت سبد خرید." }
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  try {
    await sdk.store.cart.createLineItem(
      cart.id,
      {
        variant_id: variantId,
        quantity,
      },
      {},
      headers
    )
  } catch (error: any) {
    const msg = error?.message || (error?.response?.data?.message) || ""
    const isCompleted = msg.toLowerCase().includes("completed") || msg.toLowerCase().includes("complete")

    if (isCompleted) {
      // Cart is already completed — create a new cart and retry
      console.warn("[addToCart] Cart is completed, creating new cart")
      await removeCartId()
      try {
        const newCart = await getOrSetCart(countryCode)
        if (newCart) {
          await sdk.store.cart.createLineItem(
            newCart.id,
            { variant_id: variantId, quantity },
            {},
            headers
          )
        } else {
          return { ok: false, code: "UNKNOWN", message: "خطا در ایجاد سبد خرید جدید." }
        }
      } catch (retryError: any) {
        const result = classifyAddError(retryError)
        console.error("[addToCart API Error]", retryError)
        return result
      }
    } else {
      const result = classifyAddError(error)
      console.error("[addToCart API Error]", { message: msg, status: error?.response?.status, data: error?.response?.data })
      return result
    }
  }

  const cartCacheTag = await getCacheTag("carts")
  revalidateTag(cartCacheTag)
  const fulfillmentCacheTag = await getCacheTag("fulfillment")
  revalidateTag(fulfillmentCacheTag)
  return { ok: true }
}

export async function updateLineItem({
  lineId,
  quantity,
}: {
  lineId: string
  quantity: number
}) {
  if (!lineId) {
    throw new Error("Missing lineItem ID when updating line item")
  }

  const cartId = await getCartId()

  if (!cartId) {
    throw new Error("Missing cart ID when updating line item")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  await sdk.store.cart
    .updateLineItem(cartId, lineId, { quantity }, {}, headers)
    .then(async () => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)

      const fulfillmentCacheTag = await getCacheTag("fulfillment")
      revalidateTag(fulfillmentCacheTag)
    })
    .catch(medusaError)
}

export async function deleteLineItem(lineId: string) {
  if (!lineId) {
    throw new Error("Missing lineItem ID when deleting line item")
  }

  const cartId = await getCartId()

  if (!cartId) {
    throw new Error("Missing cart ID when deleting line item")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  await sdk.store.cart
    .deleteLineItem(cartId, lineId, {}, headers)
    .then(async () => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)

      const fulfillmentCacheTag = await getCacheTag("fulfillment")
      revalidateTag(fulfillmentCacheTag)
    })
    .catch(medusaError)
}

export async function setShippingMethod({
  cartId,
  shippingMethodId,
}: {
  cartId: string
  shippingMethodId: string
}) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.store.cart
    .addShippingMethod(cartId, { option_id: shippingMethodId }, {}, headers)
    .then(async () => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)
    })
    .catch(medusaError)
}

export async function initiatePaymentSession(
  cart: HttpTypes.StoreCart,
  data: HttpTypes.StoreInitializePaymentSession
) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.store.payment
    .initiatePaymentSession(cart, data, {}, headers)
    .then(async (resp) => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)
      return resp
    })
    .catch(medusaError)
}

export async function createPaymentCollection(cartId: string) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.client
    .fetch<{ payment_collection: HttpTypes.StorePaymentCollection }>(
      `/store/payment-collections`,
      {
        method: "POST",
        body: { cart_id: cartId },
        headers,
      }
    )
    .then(async (resp) => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)
      return resp.payment_collection
    })
    .catch(medusaError)
}

export async function createPaymentSession(
  paymentCollectionId: string,
  providerId: string
) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.client
    .fetch(
      `/store/payment-collections/${paymentCollectionId}/payment-sessions`,
      {
        method: "POST",
        body: { provider_id: providerId },
        headers,
      }
    )
    .then(async () => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)
    })
    .catch(medusaError)
}

/**
 * Creates a payment session via custom endpoint that bypasses Medusa's
 * createPaymentSessionsWorkflow. The workflow has a bug where
 * createPaymentAccountHolderStep tries to resolve the provider by raw id
 * "zarinpal" but the DI container key is "pp_zarinpal_zarinpal",
 * causing AwilixResolutionError for logged-in users.
 *
 * This custom endpoint calls paymentModuleService.createPaymentSession
 * directly, bypassing the workflow and account holder step entirely.
 *
 * The provider_id is hardcoded to "pp_zarinpal_zarinpal" on the backend
 * route — whatever we send here is overridden, but we send the correct
 * value anyway for clarity.
 */
export async function createZarinpalPaymentSession(
  paymentCollectionId: string,
  cartId?: string
) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.client
    .fetch(
      `/store/zarinpal/payment-session`,
      {
        method: "POST",
        body: {
          payment_collection_id: paymentCollectionId,
          provider_id: "pp_zarinpal_zarinpal",
          cart_id: cartId || "",
        },
        headers,
      }
    )
    .then(async () => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)
    })
    .catch(medusaError)
}

export async function applyPromotions(codes: string[]) {
  const cartId = await getCartId()

  if (!cartId) {
    throw new Error("No existing cart found")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.store.cart
    .update(cartId, { promo_codes: codes }, {}, headers)
    .then(async () => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)

      const fulfillmentCacheTag = await getCacheTag("fulfillment")
      revalidateTag(fulfillmentCacheTag)
    })
    .catch(medusaError)
}

export async function applyGiftCard(code: string) {
}

export async function removeDiscount(code: string) {
}

export async function removeGiftCard(
  codeToRemove: string,
  giftCards: any[]
) {
}

export async function submitPromotionForm(
  currentState: unknown,
  formData: FormData
) {
  const code = formData.get("code") as string
  try {
    await applyPromotions([code])
  } catch (e: any) {
    return e.message
  }
}

export async function setAddresses(currentState: unknown, formData: FormData) {
  try {
    if (!formData) {
      throw new Error("No form data found when setting addresses")
    }
    const cartId = getCartId()
    if (!cartId) {
      throw new Error("No existing cart found when setting addresses")
    }

    const data = {
      shipping_address: {
        first_name: formData.get("shipping_address.first_name"),
        last_name: formData.get("shipping_address.last_name"),
        address_1: formData.get("shipping_address.address_1"),
        address_2: "",
        postal_code: formData.get("shipping_address.postal_code"),
        city: formData.get("shipping_address.city"),
        country_code: "ir",
        province: formData.get("shipping_address.province"),
        phone: formData.get("shipping_address.phone"),
      },
    } as any

    await updateCart(data)

    // Save customer name from checkout to profile using proper SDK method
    try {
      const firstName = formData.get("shipping_address.first_name") as string
      const lastName = formData.get("shipping_address.last_name") as string
      const headers = await getAuthHeaders()
      if (headers && firstName) {
        await sdk.store.customer.update(
          { first_name: firstName, last_name: lastName || undefined },
          {},
          headers
        )
        const cacheTag = await getCacheTag("customers")
        revalidateTag(cacheTag)
      }
    } catch {
      // silently fail
    }

    // Save address to customer address book if logged in (silently fail on error)
    console.log("[ADDR-DEBUG-1] blok reached")
    try {
      const addressHeaders = await getAuthHeaders()
      console.log("[ADDR-DEBUG-2] authHeaders:", !!addressHeaders)
      if (addressHeaders) {
        // Fetch current customer with addresses using same SDK pattern as retrieveCustomer
        const customer = await sdk.client.fetch<{ customer: HttpTypes.StoreCustomer }>(
          `/store/customers/me`,
          {
            method: "GET",
            query: { fields: "*addresses" },
            headers: addressHeaders,
          }
        )
        console.log("[ADDR-DEBUG-3] customer fetch result:", JSON.stringify(customer).substring(0, 200))

        const newAddress = {
          first_name: formData.get("shipping_address.first_name") as string,
          last_name: formData.get("shipping_address.last_name") as string,
          address_1: formData.get("shipping_address.address_1") as string,
          postal_code: formData.get("shipping_address.postal_code") as string,
          city: formData.get("shipping_address.city") as string,
          country_code: "ir",
          province: formData.get("shipping_address.province") as string,
          phone: formData.get("shipping_address.phone") as string,
        }

        // Check if address already exists in customer's address book
        const existingAddresses = customer.customer?.addresses || []
        const isDuplicate = existingAddresses.some((addr: any) =>
          compareAddresses(addr, newAddress)
        )
        console.log("[ADDR-DEBUG-4] compareAddresses result (isDuplicate):", isDuplicate)

        if (!isDuplicate) {
          const result = await sdk.store.customer.createAddress(newAddress, {}, addressHeaders)
          console.log("[ADDR-DEBUG-5] POST result:", JSON.stringify(result).substring(0, 200))
          const customerCacheTag = await getCacheTag("customers")
          revalidateTag(customerCacheTag)
        } else {
          console.log("[ADDR-DEBUG-5] address already exists, skipping POST")
        }
      } else {
        console.log("[ADDR-DEBUG-2b] no auth headers — user is guest")
      }
    } catch (error: any) {
      console.error("[ADDR-DEBUG-ERROR]", error?.message, error?.stack)
    }
  } catch (e: any) {
    return e.message
  }

  redirect(
    `/${formData.get("shipping_address.country_code")}/checkout?step=delivery`
  )
}

export async function placeOrder(cartId?: string) {
  const id = cartId || (await getCartId())

  if (!id) {
    throw new Error("No existing cart found when placing an order")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  const cartRes = await sdk.store.cart
    .complete(id, {}, headers)
    .then(async (cartRes) => {
      const cartCacheTag = await getCacheTag("carts")
      revalidateTag(cartCacheTag)
      return cartRes
    })
    .catch(medusaError)

  if (cartRes?.type === "order") {
    const countryCode =
      cartRes.order.shipping_address?.country_code?.toLowerCase()

    const orderCacheTag = await getCacheTag("orders")
    revalidateTag(orderCacheTag)

    removeCartId()
    redirect(`/${countryCode}/order/${cartRes?.order.id}/confirmed`)
  }

  return cartRes.cart
}

export async function updateRegion(countryCode: string, currentPath: string) {
  const cartId = await getCartId()
  const region = await getRegion(countryCode)

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`)
  }

  if (cartId) {
    await updateCart({ region_id: region.id })
    const cartCacheTag = await getCacheTag("carts")
    revalidateTag(cartCacheTag)
  }

  const regionCacheTag = await getCacheTag("regions")
  revalidateTag(regionCacheTag)

  const productsCacheTag = await getCacheTag("products")
  revalidateTag(productsCacheTag)

  redirect(`/${countryCode}${currentPath}`)
}

export async function listCartOptions() {
  const cartId = await getCartId()
  const headers = {
    ...(await getAuthHeaders()),
  }
  // G62-SHIP-1: قبلاً cache: "force-cache" بود و لیست روش‌های ارسال برای همان
  // توکن‌سبد تا بی‌نهایت کش می‌شد (تغییر وضعیت پنل در layout/ناج دیده نمی‌شد).
  // الان revalidate کوتاه ۳۰ ثانیه‌ای (سقف مجاز تسک) تا حداکثر نیم‌دقیقه به‌روز شود.
  const next = {
    ...(await getCacheOptions("shippingOptions")),
    revalidate: 30,
  }

  try {
    return await sdk.client.fetch<{
      shipping_options: HttpTypes.StoreCartShippingOption[]
    }>("/store/shipping-options", {
      query: { cart_id: cartId },
      next,
      headers,
    })
  } catch {
    return { shipping_options: [] }
  }
}