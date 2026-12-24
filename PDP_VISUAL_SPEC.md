# PDP Visual Specification – Ninja AF400 Air Fryer

## 1. Overall Page Structure and Section Order
Top-to-bottom stack:
1. Top utility bar (RTL icons + text)
2. Header bar (logo, search, icons)
3. Main navigation (horizontal menu)
4. Breadcrumb
5. Product main section (two-column: gallery + info)
6. Product tabs (Description | Specifications | Reviews)
7. Related Products carousel section
8. Recently Viewed carousel
9. Trust badges footer row

## 2. Desktop Column Proportions
Main section is split into two columns:
- Right column (Gallery): approximately 55-60% width
- Left column (Product Info + Buy Box): approximately 40-45% width
- Gap between columns: 32-40px

## 3. RTL Placement
Because the site is Persian (RTL):
- Primary gallery image and thumbnails occupy the RIGHT column
- Product Info, price, variant selector, quantity, and add-to-cart button occupy the LEFT column
- Text alignment is right-to-left throughout

## 4. Approximate Widths and Heights
- Product main image: ~500px wide × ~500px tall
- Thumbnail images: ~80px wide × ~80px tall
- Add-to-cart button: full width of left column, ~44-48px tall
- Product tabs area height: ~40px bar
- Related product cards: ~240px wide × ~320px tall

## 5. Container Maximum Width
Main content container: max-width approximately 1280px-1320px centered, with horizontal padding of ~24px on each side.

## 6. Section Padding and Gaps
- Breadcrumb padding: 16px vertical
- Product section padding: 32px vertical, 24px horizontal
- Related products section padding: 48px vertical
- Gap between product title and rating: 8-12px
- Gap between rating and description: 16px
- Gap between feature list and variant selector: 24px

## 7. Gallery Image Scale and Thumbnail Arrangement
- Main image: contained within a white/light-gray bordered square area, no visible zoom overlay
- Thumbnails: arranged horizontally below the main image
- Thumbnail count visible: 4 thumbnails
- Active thumbnail: has a visible border highlight (likely amber/gold 2px)
- Inactive thumbnails: no border or very subtle gray border
- Thumbnail spacing: 8-12px gap between each

## 8. Product Title, Model, Metadata and Rating Placement
- Product title (Persian): largest text, bold, placed at top of left column
- Model name (English, e.g. "Ninja AF400 Air Fryer"): smaller, regular weight, directly under title
- Rating stars (5 gold stars) with count (e.g. (۱۱۲ نظر)): below model
- Availability badge (موجود در انبار): next to or below rating, green dot + text

## 9. Price Hierarchy
Three price elements stacked:
- Current price: largest bold font, e.g. "۱۴,۹۸۰,۰۰۰ تومان"
- Original price: smaller, line-through, gray, e.g. "۱۹,۵۰۰,۰۰۰ تومان"
- Discount percentage: red/orange badge "۱۲٪"

## 10. Variant/Capacity Selector Design
- Label: "انتخاب سایز"
- Three rectangular buttons arranged horizontally:
  - Rightmost: "۹.۵ لیتر" (active/selected, filled background or prominent border)
  - Middle: "۶.۶ لیتر"
  - Left: "۴.۷ لیتر"
- Selected state: solid background color (likely light gray or brand color) with dark text
- Unselected state: white background with border

## 11. Quantity Selector Design
- Horizontal pill-style control:
  - Minus button (−) on right side
  - Number "۱" in center
  - Plus button (+) on left side
- Height: ~40px
- Border: 1px solid #e5e7eb
- Background: white

## 12. Add-to-Cart Button Design
- Full-width button below quantity selector
- Text: "افزودن به سبد خرید"
- Background: solid color (appears to be a muted green or teal)
- Text color: white
- Border-radius: 6-8px
- Height: ~48-52px
- Font-weight: medium/semibold

## 13. Wishlist and Compare Placement
- Below the add-to-cart button
- Two icon + text links side by side:
  - "افزودن به علاقه‌مندی‌ها" with heart icon
  - "مقایسه" with compare/refresh icon
- Text is small, dark gray, right-aligned with icon

## 14. Tabs Design and Active Underline
- Tab labels: "توضیحات محصول" | "مشخصات فنی" | "نظرات کاربران"
- Active tab ("توضیحات محصول"):
  - Text is black, bold
  - Bottom border: 2px solid amber/orange (#f59e0b or similar)
- Inactive tabs: gray text, no bottom border
- Tab bar background: white with subtle top separator

## 15. Related Products Layout
- Section title: "محصولات مرتبط" right-aligned
- Horizontal carousel with left/right navigation arrows
- Four products visible in a row
- Each card contains: product image, title, brand, rating, price, add icon button

## 16. Related Product Card Dimensions
- Image area: ~200px tall
- Title area: ~40-48px (one or two lines, truncated with ellipsis if needed)
- Rating row: ~20px
- Price row: ~24px
- Total card height: ~320-340px
- Card spacing: 16-20px gap between cards

## 17. Carousel Arrows and Behavior
- Left arrow (‹): left side of section, circular button, dark gray arrow on light circle
- Right arrow (›): right side of section
- Clicking arrows slides the carousel by one or multiple card widths
- Smooth CSS transition on the slide

## 18. Colors, Borders, Radii and Shadows
- Primary background: white (#ffffff)
- Page background: light gray (#f3f4f6 or #f9fafb)
- Primary button: muted green (#0d9488 or #059669)
- Text primary: near black (#111827)
- Text secondary: gray (#6b7280)
- Accent/active: amber/gold (#f59e0b)
- Borders: light gray (#e5e7eb)
- Border-radius: 6-8px on buttons and cards
- Card shadow: none or very subtle (box-shadow: 0 1px 3px rgba(0,0,0,0.08))
- No prominent drop shadows on main elements

## 19. Typography Sizes and Weights
- Product title: 20-24px, bold (700)
- Model name: 14-16px, regular (400), gray
- Section headers (tabs, related products): 16-18px, semibold (600)
- Body text / description: 13-14px, regular
- Price: 18-20px, bold
- Feature labels (right column icons): 12-13px, regular
- Footer/breadcrumb: 12-13px, regular, gray

## 20. Mobile Layout at 390px
- Navigation collapses to hamburger menu
- Two-column layout becomes single column
- Gallery stacks on top, full width
- Product info stacks below gallery
- Price, variant selector, quantity, and add-to-cart button stack vertically
- Related products: 1.5 cards visible with partial peek (snooth snap-scroll)
- Font sizes reduced by ~2-4px

## 21. Tablet Layout at 1024px
- Two-column layout maintained
- Gallery ≈ 50%, Info ≈ 50%
- Related products: 2-3 cards visible per row
- Horizontal padding reduced to ~16px

## 22. Desktop Layout at 1440px
- Full two-column layout with max-width container (~1280px)
- Gallery ≈ 55%, Info ≈ 45%
- Related products: 4 cards fully visible
- Generous whitespace preserved (~24-32px gaps)

## 23. Elements that Must be Removed
- Top header utility bar dark background strip (language, login, support phone)
- Mega navigation sub-menu panels
- Search bar focus states
- Zoom lens / zoom overlay on gallery
- Sticky "add to cart" sidebar
- Any promotional banners or countdown timers
- Estimated delivery or shipping cost calculators in the main PDP area
- Instagram/YouTube social proof blocks visible at bottom of screenshot

## 24. Exact Persian Labels Visible in the Reference
- سرخ کن بدون روئین نینجا مدل AF400
- Ninja AF400 Air Fryer
- موجود در انبار
- (۱۱۲ نظر)
- فناوری DualZone
- ظرفیت ۹.۵ لیتر (مناسب خانواده ≤ ۴ نفره)
- توان مصرفی ۲۴۷۰ وات
- صفحه نمایش لمسی دیجیتال
- ۶ برنامه پخت متفاوت
- قابلیت شست‌وشوی راي در فوايد ماشین ظرفشويي
- انتخاب سایز
- ۹.۵ لیتر | ۶.۶ لیتر | ۴.۷ لیتر
- تعداد محصول
- افزودن به سبد خرید
- افزودن به علاقه‌مندی‌ها
- مقایسه
- گارانتی اصالت
- ۷ روز ضمانت بازگشت
- ارسال رایگان
- پشتیبانی ۲۴ ساعته
- توضیحات محصول
- مشخصات فنی
- نظرات کاربران (۱۳۲)
- محصولات مرتبط
- محصولات مشاهده شده

## 25. Final Implementation Checklist
- [ ] Implement RTL document direction with proper font stack (Vazir or similar Persian web font)
- [ ] Build two-column product section with 55/45 or 50/50 split at desktop breakpoint
- [ ] Style gallery with one large main image + 4 horizontal thumbnails below
- [ ] Product info column: title → brand → rating → availability → description → features → variant → price → quantity → CTA → wishlist/compare
- [ ] Price hierarchy: current price bold + crossed-out original price + red discount badge
- [ ] Variant selector: 3 size options as bordered buttons with active fill
- [ ] Quantity selector: minus | number | plus in a bordered row
- [ ] Full-width green/teal add-to-cart button
- [ ] Wishlist and compare links beneath CTA with icons
- [ ] Tab bar with Description | Specifications | Reviews, active underline in amber
- [ ] Related Products title right-aligned + 4-card carousel with circular arrows
- [ ] Recently Viewed horizontal scroll row
- [ ] Remove top dark utility bar, zoom lens, sticky sidebar, promo banners
- [ ] Match exact Persian labels as specified in section 24
- [ ] Ensure mobile collapses to single column at 390px
- [ ] Ensure tablet shows 2-3 related product cards at 1024px
- [ ] Verify desktop max-width container and spacing at 1440px
- [ ] Use only specified colors, 6-8px radii, zero-to-minimal shadows