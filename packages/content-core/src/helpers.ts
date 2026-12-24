import { z } from "zod"

/**
 * Reusable Section Template — the shared shape every homepage section follows:
 *
 *   block file (schema + defaults + resolver)  →  registry entry  →  store home
 *   resolver slot  →  admin editor (SectionCard)  →  storefront grid component
 *
 * `defineSectionBlock` gives future sections (inspiring banners, best sellers,
 * shop by room, new arrivals, brands, magazine, testimonials) a typed factory
 * so a new section is hours, not days:
 *
 *   export const mySection = defineSectionBlock({
 *     type: "best_sellers",
 *     version: 1,
 *     schema: z.object({ settings: z.object({ ... }) }),
 *     defaults: { settings: { ... } },
 *     label: "پرفروش‌ترین‌ها",
 *     resolve(raw) { ... return hydrated data ... },
 *   })
 */
export interface SectionBlockDef<
  TSchema extends z.ZodType = z.ZodType,
  TOut = z.infer<TSchema>,
> {
  type: string
  version: number
  schema: TSchema
  defaults: z.infer<TSchema>
  label: string
  /** Shared resolver (admin GET + store GET) — aligns invalid data to defaults. */
  resolve: (raw: unknown) => TOut
}

export function defineSectionBlock<
  TSchema extends z.ZodType,
>(def: SectionBlockDef<TSchema>) {
  return def
}

/** Settings-only block factory for the simplest next sections (labels/subtitles only). */
export function settingsOnlyBlock(opts: {
  type: string
  label: string
  defaultSettings: Record<string, unknown>
}) {
  const schema = z.object({ settings: z.record(z.string(), z.unknown()) })
  return defineSectionBlock({
    type: opts.type,
    version: 1,
    schema,
    defaults: { settings: opts.defaultSettings },
    label: opts.label,
    resolve(raw: unknown) {
      const block = (raw || {}) as { settings?: Record<string, unknown> }
      const parsed = schema.safeParse(block)
      return parsed.success ? parsed.data : { settings: opts.defaultSettings }
    },
  })
}