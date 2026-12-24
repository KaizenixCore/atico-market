import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

/**
 * G45 diagnostic (read-only, run via `npx medusa exec`):
 *  - does brand.sort_order physically exist?
 *  - what do Medusa's own migration records say for the brand module?
 * Never writes anything.
 */
export default async function g45MigrationDiagnostic({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const pg: any = container.resolve(ContainerRegistrationKeys.PG_CONNECTION)

  try {
    const cols = await pg.raw(
      `select column_name, data_type, column_default
         from information_schema.columns
        where table_name = 'brand' and table_schema = 'public'
        order by ordinal_position`
    )
    logger.info(`[g45] brand columns: ${JSON.stringify(cols.rows || cols)}`)

    const idx = await pg.raw(
      `select indexname from pg_indexes where tablename = 'brand' order by indexname`
    )
    logger.info(`[g45] brand indexes: ${JSON.stringify((idx.rows || idx).map?.((r: any) => r.indexname) ?? idx)}`)

    const tbls = await pg.raw(
      `select table_schema, table_name from information_schema.tables
        where table_name ilike '%migration%' order by 1,2`
    )
    logger.info(`[g45] migration tables: ${JSON.stringify(tbls.rows || tbls)}`)

    const recs = await pg.raw(
      `select name from mikro_orm_migrations
        where name ilike '%202609%' or name ilike '%brand%'
        order by name`
    )
    logger.info(`[g45] migration records: ${JSON.stringify((recs.rows || recs).map?.((r: any) => r.name) ?? recs)}`)
  } catch (e: any) {
    logger.error(`[g45] diagnostic failed: ${e?.message || e}`)
  }
}
