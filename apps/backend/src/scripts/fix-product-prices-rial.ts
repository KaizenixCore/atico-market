import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { Pool } from "pg"

/**
 * Fix the 6 seeded test products' prices: they were stored as Toman but
 * the project convention is Rial (amount = Rial, display = ÷10 + "تومان").
 * Multiply by 10 to align with the rest of the DB.
 *
 * Idempotent: skips any price whose amount is already > 100,000,000.
 * Only touches the 6 handles below. Never touches other products.
 * Uses raw SQL with full filtering at every level (product → variant →
 * price_set → price) to avoid touching orphaned/zombie price rows.
 */
const HANDLES = [
  "samsung-tv-55-4k",
  "lg-tv-55-4k",
  "sony-tv-65-8k",
  "samsung-fridge-side-26",
  "lg-fridge-twin-22",
  "midea-fridge-single-18",
]

const THRESHOLD = 100_000_000

export default async function fixProductPricesRial({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const dbPool = new Pool({
    connectionString: process.env.DATABASE_URL || "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
    max: 1,
  })

  let updated = 0
  let skipped = 0

  for (const handle of HANDLES) {
    // Full-path query: product → live variant → live price_set link → live price
    const res = await dbPool.query(
      `SELECT pr.id, pr.amount, pr.raw_amount
       FROM product p
       JOIN product_variant pv ON pv.product_id = p.id AND pv.deleted_at IS NULL
       JOIN product_variant_price_set pvps ON pvps.variant_id = pv.id AND pvps.deleted_at IS NULL
       JOIN price_set ps ON ps.id = pvps.price_set_id AND ps.deleted_at IS NULL
       JOIN price pr ON pr.price_set_id = ps.id AND pr.deleted_at IS NULL
       WHERE p.handle = $1 AND pr.currency_code = 'irr'`,
      [handle]
    )

    for (const row of res.rows) {
      const amount = Number(row.amount)
      if (amount > THRESHOLD) {
        skipped++
        continue
      }
      const newAmount = amount * 10
      const newRaw = JSON.stringify({ value: String(newAmount), precision: 20 })
      await dbPool.query(
        `UPDATE price SET amount = $1, raw_amount = $2::jsonb, updated_at = NOW() WHERE id = $3`,
        [newAmount, newRaw, row.id]
      )
      updated++
      logger.info(`Fixed price ${row.id}: ${amount} -> ${newAmount} (${handle})`)
    }
  }

  await dbPool.end()
  logger.info("=== FIX PRICES COMPLETE ===")
  logger.info(`Updated: ${updated}`)
  logger.info(`Skipped (already > threshold): ${skipped}`)
}
