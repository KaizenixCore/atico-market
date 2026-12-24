import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { BRAND_MODULE } from "../modules/brand"
import { CONTENT_MODULE } from "../modules/content"

const DEFAULT_TITLE = "برندهایی که به آن‌ها اعتماد داریم"

/**
 * G45 probe / seeder — touches the DB **only through Medusa's own module
 * services** (no psql, no raw SQL), exactly like the rest of src/scripts.
 *
 * Usage:
 *   npx medusa exec ./src/scripts/g45-brand-probe.ts          # → auto mode
 *   npx medusa exec ./src/scripts/g45-brand-probe.ts manual   # → manual mode
 *
 * [1] Proves `brand.sort_order` exists AND is mapped by the module (ordering the
 *     query by it would throw if the column/model disagreed).
 * [2] Publishes the «برندها» section so GET /store/content/home can be probed
 *     for both modes (the admin form writes the same shape via PUT).
 */
export default async function g45BrandProbe({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const brands: any = container.resolve(BRAND_MODULE)
  const content: any = container.resolve(CONTENT_MODULE)

  const mode = process.argv.includes("manual") ? "manual" : "auto"

  // ── [1] sort_order column + module mapping ────────────────────────────────
  let ids: string[] = []
  try {
    const rows: any[] = await brands.listBrands(
      {},
      { take: 20, order: { sort_order: "ASC", name: "ASC" } }
    )
    ids = rows.map((r) => r.id)
    logger.info(`[g45] sort_order column OK — ${rows.length} live brand(s)`)
    for (const r of rows) {
      logger.info(
        `[g45]   order=${r.sort_order} | ${r.name} | active=${r.is_active} | ` +
          `slug=${r.slug ?? "-"} | logo=${r.logo_url ? "yes" : "no"}`
      )
    }
  } catch (e: any) {
    logger.error(`[g45] sort_order FAILED: ${e?.message}`)
    return
  }

  // ── [2] publish the section in the requested mode ─────────────────────────
  // manual = the last two brands in REVERSE order + one NON-EXISTENT id wedged
  // between them. Nothing but a correct resolver can produce that output:
  //   brand_ids order must be respected AND the bogus id silently dropped.
  //
  // G45_BRAND_IDS="id1,id2,..." overrides that synthetic list, which is how an
  // existing admin selection is restored verbatim after a manual-mode probe.
  const BOGUS_ID = "brnd_01G45NOSUCHBRAND00000000"
  const envIds = (process.env.G45_BRAND_IDS || "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0)
  const manualIds =
    envIds.length > 0
      ? envIds
      : ids.length >= 2
        ? [ids[1], BOGUS_ID, ids[0]]
        : [BOGUS_ID, ...ids.slice(0, 1)]

  const block = {
    settings: {
      title: DEFAULT_TITLE,
      mode,
      brand_ids: mode === "manual" ? manualIds : [],
      max_items: 20,
      is_enabled: true,
    },
  }

  const saved = await content.upsertSection("brands", {
    title: "برندها",
    status: "published",
    draft_data: block,
    published_data: block,
    published_at: new Date(),
  })
  logger.info(`[g45] section published — mode=${mode} status=${saved.status}`)
  if (mode === "manual") logger.info(`[g45] brand_ids (expected order) = ${JSON.stringify(manualIds)}`)

  const readBack: any = await content.getSection("brands")
  logger.info(`[g45] read-back published_data = ${JSON.stringify(readBack?.published_data)}`)
}
