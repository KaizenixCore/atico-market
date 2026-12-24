import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { CONTENT_MODULE } from "../modules/content"

/**
 * G45 probe helper — restores the «برندها» section to the exact state the
 * admin panel had saved before the auto/manual probe ran (manual mode with the
 * three originally picked brands). Writes ONLY through Medusa's content module
 * service — no psql, no raw SQL.
 *
 * Usage: npx medusa exec ./src/scripts/g45-restore-brands.ts
 */
const ORIGINAL = {
  settings: {
    title: "برندهایی که به آن‌ها اعتماد داریم",
    mode: "manual" as const,
    brand_ids: [
      "brnd_01M39N011F49DTSN8K76Q03BPQ", // ام ان دی — MND
      "brnd_01M2XEJ0R9MHQ3B1RE6H16H3AM", // Bioxcin
      "brnd_01M2WTZTCJXJJJZMBZCW2FBGTN", // Garnier
    ],
    max_items: 20,
    is_enabled: true,
  },
}

export default async function g45RestoreBrands({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const content: any = container.resolve(CONTENT_MODULE)

  const saved = await content.upsertSection("brands", {
    title: "برندها",
    status: "published",
    draft_data: ORIGINAL,
    published_data: ORIGINAL,
    published_at: new Date(),
  })

  const readBack: any = await content.getSection("brands")
  logger.info(`[g45] restored — status=${saved.status}`)
  logger.info(`[g45] published_data = ${JSON.stringify(readBack?.published_data)}`)
}
