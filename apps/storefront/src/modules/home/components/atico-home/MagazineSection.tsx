import { ChevronLeft } from "lucide-react"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { getBlogCategories, getHomeBlogPosts } from "@lib/data/blog"
import BlogCarousel from "./BlogCarousel"

/**
 * G48 — «مجله و راهنمای خرید آتیکو» homepage section.
 *
 * There is NO hardcoded article array anymore: the cards come live from
 * /store/blog/posts (published only — featured first, max 8). The section
 * header/link/card look keep the exact pre-G48 visual contract (navy title,
 * orange «مشاهده همه مقالات» → /ir/blog, rounded white card). A section with
 * zero published posts returns null → it NEVER renders (hide-don't-break).
 * The carousel itself lives in `BlogCarousel.tsx` (client): autoplay ~4s,
 * infinite loop, pause on hover/touch, RTL, mobile swipe, reduced-motion
 * aware — SSR-safe like the G45 brands bar (no first-paint flicker).
 */
export default async function MagazineSection() {
  const posts = await getHomeBlogPosts()
  if (posts.length === 0) return null

  const categories = await getBlogCategories()
  const categoryNames: Record<string, string> = {}
  for (const category of categories) {
    categoryNames[category.id] = category.title
  }

  return (
    <section className="bg-white rounded-xl shadow-sm mx-auto content-container my-3 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-50">
        <h2 className="text-lg font-bold text-[#1a2744]">مجله و راهنمای خرید آتیکو</h2>
        <LocalizedClientLink
          href="/blog"
          className="text-[#f47b20] text-sm font-medium hover:underline flex items-center gap-1"
        >
          <ChevronLeft size={16} />
          مشاهده همه مقالات
        </LocalizedClientLink>
      </div>

      {/* Carousel — snap track, arrows md+, swipe + autoplay on mobile/desktop */}
      <div className="relative px-5 py-5">
        <BlogCarousel posts={posts} categoryNames={categoryNames} />
      </div>
    </section>
  )
}
