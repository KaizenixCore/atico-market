import type { MedusaContainer } from "@medusajs/framework/types"
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs"
import { join } from "path"

/**
 * ============================================================
 * Scheduled Job: Cleanup Abandoned Carts
 *
 * Runs daily at midnight (00:00) to automatically delete
 * abandoned carts that are older than the configured threshold
 * (default 7 days) and are not linked to any completed orders.
 *
 * The job is gated by a toggle stored in a local JSON file.
 * ============================================================
 */

interface AutoCleanConfig {
  enabled: boolean
  daysThreshold: number
  lastRun?: string
  nextRun?: string
}

const STORAGE_DIR = process.env.MEDUSA_STORAGE_DIR
  ? join(process.env.MEDUSA_STORAGE_DIR)
  : join(process.cwd(), ".local-storage")
const STORAGE_PATH = join(STORAGE_DIR, "maintenance-auto-clean.json")

function loadConfig(): AutoCleanConfig | null {
  try {
    if (existsSync(STORAGE_PATH)) {
      const data = readFileSync(STORAGE_PATH, "utf-8")
      return JSON.parse(data) as AutoCleanConfig
    }
  } catch {
    // File doesn't exist or is corrupted
  }
  return null
}

function updateLastRun(): void {
  try {
    const config = loadConfig() || { enabled: false, daysThreshold: 7 }
    config.lastRun = new Date().toISOString()
    if (!existsSync(STORAGE_DIR)) {
      mkdirSync(STORAGE_DIR, { recursive: true })
    }
    writeFileSync(STORAGE_PATH, JSON.stringify(config, null, 2), "utf-8")
  } catch {
    // Best-effort
  }
}

export default async function cleanupAbandonedCarts(
  container: MedusaContainer
): Promise<void> {
  console.log("[CLEANUP-JOB] Starting abandoned cart cleanup...")

  // ─── Check if auto-clean is enabled ──────────────────────────────────────
  const config = loadConfig()
  if (!config || !config.enabled) {
    console.log("[CLEANUP-JOB] Auto-clean is disabled. Skipping.")
    return
  }

  const daysThreshold = config.daysThreshold || 7
  console.log(`[CLEANUP-JOB] Auto-clean enabled. Threshold: ${daysThreshold} days`)

  try {
    const cartModuleService = container.resolve(Modules.CART) as any
    const queryService = container.resolve(ContainerRegistrationKeys.QUERY) as any

    // Calculate cutoff date
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - daysThreshold)

    // ─── SAFETY: Fetch only carts that meet all criteria ───────────────────
    const [carts] = await (cartModuleService as any).listAndCountCarts(
      {
        $and: [
          { completed_at: null as any },
          { created_at: { $lt: cutoffDate.toISOString() } },
        ],
      },
      {
        select: ["id", "completed_at", "created_at"],
        take: 100,
        skip: 0,
      }
    )

    console.log(`[CLEANUP-JOB] Found ${carts.length} abandoned carts to process`)

    let deletedCount = 0
    let skippedCount = 0

    for (const cart of carts) {
      try {
        // ─── SAFETY CHECK: Must NOT be linked to any order ────────────────
        // In Medusa v2, Cart-Order relationship is a Module Link, not a direct DB column.
        // Use query.graph on the "cart" entity with the "order" relation to check linkage.
        let hasOrder = false
        try {
          const { data: cartWithOrder } = await queryService.graph({
            entity: "cart",
            fields: ["id", "order.id"],
            filters: { id: cart.id },
          })
          hasOrder = cartWithOrder?.[0]?.order != null
          if (hasOrder) {
            console.log(`[CLEANUP-JOB] Cart ${cart.id} SKIPPED: has linked order ${cartWithOrder[0].order.id}`)
          } else {
            console.log(`[CLEANUP-JOB] Cart ${cart.id}: hasOrder=false → eligible for deletion`)
          }
        } catch (err: any) {
          // Order check failed — skip to be safe
          hasOrder = true // Assume linked to be safe
          console.log(`[CLEANUP-JOB] Cart ${cart.id} SKIPPED: order check via query.graph failed - ${err?.message}`)
        }

        if (hasOrder) {
          skippedCount++
          continue
        }

        // ─── SAFETY CHECK: Double-check completed_at ──────────────────────
        if (cart.completed_at !== null) {
          skippedCount++
          continue
        }

        // ─── All checks passed — delete the cart ──────────────────────────
        await cartModuleService.deleteCarts(cart.id)
        deletedCount++
      } catch (err: any) {
        console.error(`[CLEANUP-JOB] Error processing cart ${cart.id}:`, err?.message)
        skippedCount++
      }
    }

    console.log(
      `[CLEANUP-JOB] Complete. Deleted: ${deletedCount}, Skipped: ${skippedCount}`
    )

    // Update last run timestamp
    updateLastRun()
  } catch (error: any) {
    console.error("[CLEANUP-JOB] Fatal error:", error?.message)
  }
}

export const config = {
  name: "cleanup-abandoned-carts",
  schedule: "0 0 * * *", // Every day at midnight
}