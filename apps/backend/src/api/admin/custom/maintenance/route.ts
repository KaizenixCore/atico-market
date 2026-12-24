import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils"

/**
 * ============================================================
 * /admin/custom/maintenance
 *
 * Maintenance operations:
 *   - GET:  List abandoned carts (completed_at IS NULL, older than N days)
 *   - POST: Clear cache or delete abandoned carts (with safety checks)
 * ============================================================
 */

interface AbandonedCartItem {
  id: string
  title: string
  quantity: number
  unit_price: number
  thumbnail?: string
  variant_sku?: string
  product_title?: string
}

interface AbandonedCart {
  id: string
  email?: string | null
  customer_id?: string | null
  created_at?: string | Date
  updated_at?: string | Date
  completed_at?: string | Date | null
  region_id?: string | null
  currency_code?: string
  total?: number
  item_total?: number
  items?: AbandonedCartItem[]
  customer_first_name?: string
  customer_last_name?: string
  customer_phone?: string
  shipping_phone?: string
  shipping_first_name?: string
  shipping_last_name?: string
}

// ─── GET: List abandoned carts ──────────────────────────────────────────────

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const days = parseInt(req.query.days as string)
    const queryService = req.scope.resolve("query") as any

    const filters: Record<string, any> = {
      completed_at: null as any,
    }

    if (days && days > 0) {
      const cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - days)
      filters.created_at = { $lte: cutoffDate.toISOString() }
    }

    const { data: carts, metadata } = await queryService.graph({
      entity: "cart",
      fields: [
        "id",
        "email",
        "customer_id",
        "created_at",
        "updated_at",
        "completed_at",
        "region_id",
        "currency_code",
        "total",
        "item_total",
        "items.id",
        "items.title",
        "items.quantity",
        "items.unit_price",
        "items.thumbnail",
        "items.variant_sku",
        "items.product_title",
        "shipping_address.id",
        "shipping_address.first_name",
        "shipping_address.last_name",
        "shipping_address.phone",
      ],
      filters,
      pagination: {
        skip: 0,
        take: 100,
      },
    })

    let customersMap: Record<string, any> = {}
    const customerIds = (carts || [])
      .map((c: any) => c.customer_id)
      .filter(Boolean)

    if (customerIds.length > 0) {
      try {
        const { data: customers } = await queryService.graph({
          entity: "customer",
          fields: ["id", "first_name", "last_name", "phone"],
          filters: { id: customerIds },
          pagination: { skip: 0, take: customerIds.length },
        })
        for (const c of customers || []) {
          customersMap[c.id] = c
        }
      } catch {
        // Customer query may fail
      }
    }

    const enrichedCarts: AbandonedCart[] = (carts || []).map((cart: any) => {
      const customer = cart.customer_id ? customersMap[cart.customer_id] : null
      const shipAddr = cart.shipping_address || {}

      return {
        id: cart.id,
        email: cart.email,
        customer_id: cart.customer_id,
        created_at: cart.created_at,
        updated_at: cart.updated_at,
        completed_at: cart.completed_at,
        region_id: cart.region_id,
        currency_code: cart.currency_code,
        total: cart.total,
        item_total: cart.item_total,
        customer_first_name: customer?.first_name || shipAddr.first_name || "",
        customer_last_name: customer?.last_name || shipAddr.last_name || "",
        customer_phone: customer?.phone || shipAddr.phone || "",
        shipping_phone: shipAddr.phone || "",
        items: (cart.items || []).map((item: any) => ({
          id: item.id,
          title: item.title || item.product_title || "",
          quantity: item.quantity,
          unit_price: item.unit_price,
          thumbnail: item.thumbnail,
          variant_sku: item.variant_sku,
          product_title: item.product_title,
        })),
      }
    })

    res.json({
      carts: enrichedCarts,
      count: metadata?.count || enrichedCarts.length,
      days: days || 0,
    })
  } catch (error: any) {
    console.error("[MAINTENANCE-GET] Error:", error)
    res.status(500).json({
      error: "خطا در دریافت سبدهای رها شده",
      details: error?.message,
    })
  }
}

// ─── POST: Clear cache or delete carts ──────────────────────────────────────

export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = (req.body || {}) as Record<string, unknown>
    const action = body.action as string

    if (action === "clear-cache") {
      return await handleClearCache(req, res)
    }

    if (action === "delete-carts") {
      return await handleDeleteCarts(req, res)
    }

    res.status(400).json({
      success: false,
      error: "عمل نامعتبر. از clear-cache یا delete-carts استفاده کنید.",
    })
  } catch (error: any) {
    console.error("[MAINTENANCE-POST] Error:", error)
    res.status(500).json({
      success: false,
      error: error?.message || "خطا در عملیات نگهداری",
    })
  }
}

// ─── Clear Cache ────────────────────────────────────────────────────────────

async function handleClearCache(
  _req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const startTime = Date.now()
  try {
    const cacheService = _req.scope.resolve(Modules.CACHE) as any
    let cacheInfo = { cleared: false, method: "none" }

    if (cacheService) {
      if (typeof cacheService.clear === "function") {
        await cacheService.clear()
        cacheInfo = { cleared: true, method: "clear() — full cache flush" }
        console.log("[MAINTENANCE] Cache cleared via clear()")
      } else if (typeof cacheService.invalidate === "function") {
        await cacheService.invalidate("*")
        cacheInfo = { cleared: true, method: "invalidate('*') — wildcard invalidation" }
        console.log("[MAINTENANCE] Cache cleared via invalidate('*')")
      }
    }

    const elapsed = Date.now() - startTime

    res.json({
      success: true,
      message: "کش سیستم با موفقیت پاک شد",
      details: {
        method: cacheInfo.method,
        duration: `${elapsed}ms`,
        timestamp: new Date().toISOString(),
        note: "تمام کش‌های موقت (transient/cache keys) پاک شدند. دیتابیس و اطلاعات اصلی بدون تغییر باقی ماند.",
      },
    })
  } catch (error: any) {
    console.error("[MAINTENANCE-CACHE] Error:", error)
    res.status(500).json({
      success: false,
      error: error?.message || "خطا در پاک‌سازی کش",
    })
  }
}

// ─── Delete Abandoned Carts (with safety checks) ────────────────────────────

async function handleDeleteCarts(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  const body = (req.body || {}) as Record<string, unknown>
  const cartIds = body?.cartIds as string[] | undefined
  const daysThreshold = parseInt(req.query.days as string)

  console.log("[MAINTENANCE-DELETE] Request received:", {
    cartIds,
    daysThreshold,
    bodyKeys: Object.keys(body),
  })

  if (!cartIds || !Array.isArray(cartIds) || cartIds.length === 0) {
    res.status(400).json({
      success: false,
      error: "لیست سبدهای خرید ارسال نشده است",
    })
    return
  }

  const cartModuleService = req.scope.resolve(Modules.CART) as any
  const queryService = req.scope.resolve(ContainerRegistrationKeys.QUERY) as any

  const results: { id: string; success: boolean; reason?: string }[] = []
  let deletedCount = 0

  for (const cartId of cartIds) {
    console.log(`[MAINTENANCE-DELETE] Processing cart ${cartId}`)

    try {
      // ─── SAFETY CHECK 1: Fetch the cart ────────────────────────────────
      let cart: any
      try {
        cart = await cartModuleService.retrieveCart(cartId, {
          select: ["id", "completed_at", "created_at"],
        })
        console.log(`[MAINTENANCE-DELETE] Cart ${cartId} fetched:`, {
          completed_at: cart?.completed_at,
          created_at: cart?.created_at,
        })
      } catch (err: any) {
        console.log(`[MAINTENANCE-DELETE] Cart ${cartId} not found:`, err?.message)
        results.push({ id: cartId, success: false, reason: "سبد خرید یافت نشد" })
        continue
      }

      // ─── SAFETY CHECK 2: completed_at must be NULL ─────────────────────
      if (cart.completed_at !== null && cart.completed_at !== undefined) {
        console.log(`[MAINTENANCE-DELETE] Cart ${cartId} SKIPPED: completed_at = ${cart.completed_at}`)
        results.push({
          id: cartId,
          success: false,
          reason: "سبد خرید تکمیل شده است (completed_at IS NOT NULL)",
        })
        continue
      }

      // ─── SAFETY CHECK 3: Must NOT be linked to any order ───────────────
      // In Medusa v2, Cart-Order relationship is a Module Link, not a direct DB column.
      // Use query.graph on the "cart" entity with the "order" relation to check linkage.
      try {
        const { data: cartWithOrder } = await queryService.graph({
          entity: "cart",
          fields: ["id", "order.id"],
          filters: { id: cartId },
        })
        const hasOrder = cartWithOrder?.[0]?.order != null
        if (hasOrder) {
          console.log(`[MAINTENANCE-DELETE] Cart ${cartId} SKIPPED: has linked order ${cartWithOrder[0].order.id}`)
          results.push({
            id: cartId,
            success: false,
            reason: "سبد خرید به یک سفارش متصل است",
          })
          continue
        }
        console.log(`[MAINTENANCE-DELETE] Cart ${cartId}: hasOrder=false → eligible for deletion`)
      } catch (err: any) {
        console.log(`[MAINTENANCE-DELETE] Cart ${cartId} SKIPPED: order check via query.graph failed - ${err?.message}`)
        results.push({
          id: cartId,
          success: false,
          reason: "امکان بررسی اتصال به سفارش وجود ندارد — به‌دلیل احتیاط حذف نشد",
        })
        continue
      }

      // ─── SAFETY CHECK 4: Age check (only if daysThreshold > 0) ────────
      if (daysThreshold && daysThreshold > 0) {
        const cutoffDate = new Date()
        cutoffDate.setDate(cutoffDate.getDate() - daysThreshold)
        const cartCreatedAt = cart.created_at ? new Date(cart.created_at) : new Date(0)

        if (cartCreatedAt >= cutoffDate) {
          console.log(
            `[MAINTENANCE-DELETE] Cart ${cartId} SKIPPED: too young. Created: ${cart.created_at}, cutoff: ${cutoffDate.toISOString()}`
          )
          results.push({
            id: cartId,
            success: false,
            reason: `سبد خرید جدیدتر از ${daysThreshold} روز است`,
          })
          continue
        }
      }

      // ─── All safety checks passed — delete the cart ────────────────────
      console.log(`[MAINTENANCE-DELETE] Cart ${cartId} PASSED all safety checks. Deleting...`)
      await cartModuleService.deleteCarts(cartId)
      deletedCount++
      results.push({ id: cartId, success: true })
      console.log(`[MAINTENANCE-DELETE] Cart ${cartId} deleted successfully`)
    } catch (error: any) {
      console.error(`[MAINTENANCE-DELETE] Error deleting cart ${cartId}:`, error?.message || error)
      results.push({
        id: cartId,
        success: false,
        reason: error?.message || "خطا در حذف",
      })
    }
  }

  console.log("[MAINTENANCE-DELETE] Final result:", {
    deletedCount,
    totalRequested: cartIds.length,
    successCount: results.filter((r) => r.success).length,
    failureCount: results.filter((r) => !r.success).length,
  })

  const allSkipped = deletedCount === 0 && cartIds.length > 0
  const message = allSkipped
    ? `${cartIds.length} سبد خرید حذف نشدند — همه به‌دلیل عدم احراز شرایط ایمنی رد شدند`
    : `${deletedCount} سبد خرید با موفقیت حذف شد`

  // Return real success: false if nothing was actually deleted
  res.json({
    success: deletedCount > 0,
    deletedCount,
    totalRequested: cartIds.length,
    results,
    message,
  })
}