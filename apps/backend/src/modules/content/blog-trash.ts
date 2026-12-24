import { Pool } from "pg"

/**
 * G48-4 — guarded HARD delete for a blog post row.
 *
 * Mirrors the G34 brands precedent (`DELETE FROM brand WHERE id = $1 AND
 * deleted_at IS NOT NULL`): the DB itself refuses to purge a live row, so the
 * "permanent delete only from the trash" rule is enforced server-side, not just
 * in the UI. Bulk helpers keep a single audited SQL statement.
 */
const dbPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://atico:atico_pass@localhost/medusa-my-medusa-store",
  max: 2,
})

/** Returns true when a row was actually removed (soft-deleted rows only). */
export async function hardDeleteBlogPostRow(id: string): Promise<boolean> {
  const { rowCount } = await dbPool.query(
    `DELETE FROM blog_post WHERE id = $1 AND deleted_at IS NOT NULL`,
    [id]
  )
  return Boolean(rowCount)
}

/** Bulk variant — same guard, one statement, returns the removed count. */
export async function hardDeleteBlogPostRows(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0
  const { rowCount } = await dbPool.query(
    `DELETE FROM blog_post WHERE id = ANY($1::text[]) AND deleted_at IS NOT NULL`,
    [ids]
  )
  return rowCount || 0
}