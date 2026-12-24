import { z } from "zod"

/**
 * C1 — zod peer version guarantee. content-core ships zod only as a peer/dev
 * dependency so a single 4.4.3 is hoisted across the workspace. This runtime
 * const documents the expected major/minor contract (checked in a unit test).
 */
export const ZOD_CONTRACT = { major: 4, minor: 4 } as const

/** Shared media shape (D5).
 * Shared media shape (D5).
 * In the Hero MVP, images are rendered as CSS background (no next/image), so
 * width/height are retained in the schema for future CLS-safe layout but are
 * optional today. url + alt are required.
 */
export const mediaSchema = z.object({
  url: z.string().min(1, "آدرس تصویر الزامی است"),
  alt: z.string().default(""),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  mobileUrl: z.string().optional(),
  mobileWidth: z.number().int().positive().optional(),
  mobileHeight: z.number().int().positive().optional(),
  focalPoint: z.object({ x: z.number(), y: z.number() }).optional(),
  blurDataURL: z.string().optional(),
})

export type Media = z.infer<typeof mediaSchema>

/** Internal link shape used by CTAs (link-picker compatible, manual URL fallback). */
export const linkSchema = z.object({
  label: z.string().min(1, "متن دکمه الزامی است"),
  href: z.string().min(1, "آدرس مقصد الزامی است"),
  newTab: z.boolean().default(false),
})

export type Link = z.infer<typeof linkSchema>