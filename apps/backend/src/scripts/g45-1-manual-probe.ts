import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { CONTENT_MODULE } from "../modules/content"

const LOGO_A = "https://api.aticomarket.com/static/1790251629935-MND-Brands_logo.webp"
const LOGO_B = "https://api.aticomarket.com/static/1789842225733-bioxcin.webp"
const LOGO_C = "https://api.aticomarket.com/static/1789821704685-granier.jpeg"

/**
 * G45.1 probe — touches the DB only through Medusa's module services.
 *
 *   npx medusa exec ./src/scripts/g45-1-manual-probe.ts          # → auto
 *   npx medusa exec ./src/scripts/g45-1-manual-probe.ts manual   # → manual
 *
 * manual publishes two ACTIVE custom items (one with explicit `href`, one that
 * must resolve to /brands/{slug}) + one INACTIVE item (must be dropped), which
 * is exactly the matrix GET /store/content/home is probed against afterwards.
 */
export default async function g451ManualProbe({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const content: any = container.resolve(CONTENT_MODULE)

  const mode = process.argv.includes("manual") ? "manual" : "auto"

  const block = {
    settings: {
      title: "برندهایی که به آن‌ها اعتماد داریم",
      mode,
      brand_ids: [],
      manual_items:
        mode === "manual"
          ? [
              {
                id: "test-href-item",
                name: "برند با لینک دلخواه",
                logo_url: LOGO_A,
                slug: null,
                href: "/brands/asdsaf",
                is_active: true,
              },
              {
                id: "test-slug-item",
                name: "برند با اسلاگ",
                logo_url: LOGO_B,
                slug: "samsung",
                href: null,
                is_active: true,
              },
              {
                id: "test-inactive-item",
                name: "برند مخفی",
                logo_url: LOGO_C,
                slug: null,
                href: null,
                is_active: false,
              },
            ]
          : [],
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
  logger.info(`[g45-1] section published — mode=${mode} status=${saved.status}`)
}