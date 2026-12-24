import Image from "next/image"
import { Calendar, Clock } from "lucide-react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { formatJalaliDateOnly } from "@lib/date-utils"
import { toPersianDigits } from "@lib/util/fa-num"
import { resolveMediaUrl } from "@lib/public-urls"
import type { BlogPostListItem } from "@lib/data/blog"

/**
 * BlogPostCard — the shared article card (archive grid, related, category page
 * and homepage carousel all reuse it). Card anatomy per G48 spec: 16:9 cover
 * (next/image, lazy), category badge, 2-line clamped title, 2-line clamped
 * excerpt, Persian (Jalali) date + reading time, soft hover that respects
 * `prefers-reduced-motion`.
 */
export function BlogPostCard({
  post,
  categoryName,
}: {
  post: BlogPostListItem
  categoryName: string | null
}) {
  const date = post.published_at ? formatJalaliDateOnly(post.published_at) : null
  const readTime =
    typeof post.reading_time === "number" && post.reading_time > 0
      ? `${toPersianDigits(post.reading_time)} دقیقه مطالعه`
      : null
  // G62-DEV-MEDIA — cover_image از API نسبی (/static/...) است؛ بدون اتصال به
  // origin بک‌اند، next/image از storefront درخواست می‌کند → 404.
  const cover = resolveMediaUrl(post.cover_image) || null

  return (
    <LocalizedClientLink
      href={`/blog/${post.slug}`}
      className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-[#f47b20]/30 hover:shadow-[0_8px_25px_rgba(15,23,42,0.12)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="relative aspect-video overflow-hidden bg-[#f2f5f9]">
        {cover ? (
          <Image
            src={cover}
            alt={post.cover_alt || post.title}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
            sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 300px"
            quality={72}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="rounded-2xl bg-[#1a2744]/80 px-3 py-1.5 text-[11px] font-bold text-white">
              آتیکو مارکت
            </span>
          </div>
        )}
        {categoryName && (
          <span className="absolute right-2.5 top-2.5 z-10 rounded-full bg-[#1a2744]/85 px-2 py-0.5 text-[10px] font-medium text-white">
            {categoryName}
          </span>
        )}
      </div>

      <div className="p-3.5 text-right">
        <h3 className="line-clamp-2 text-[13px] font-bold leading-relaxed text-[#1a2744] group-hover:text-[#f47b20] transition-colors duration-150 motion-reduce:transition-none">
          {post.title}
        </h3>
        {post.excerpt && (
          <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-slate-500">{post.excerpt}</p>
        )}

        {(date || readTime) && (
          <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-400">
            {date && (
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {date}
              </span>
            )}
            {readTime && (
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {readTime}
              </span>
            )}
          </div>
        )}
      </div>
    </LocalizedClientLink>
  )
}