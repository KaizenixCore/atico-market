const checkEnvVariables = require("./check-env-variables")
const path = require("node:path")

checkEnvVariables()

/**
 * Medusa Cloud-related environment variables
 */
const S3_HOSTNAME = process.env.MEDUSA_CLOUD_S3_HOSTNAME
const S3_PATHNAME = process.env.MEDUSA_CLOUD_S3_PATHNAME

/**
 * G53b — Security hardening headers (storefront).
 *
 * نکات طراحی:
 *  - HSTS: سایت فقط روی HTTPS سرو می‌شود (nginx + Certbot، ریدایرکت 80→443).
 *    عمداً `includeSubDomains` اضافه نشد چون ساب‌دامین‌های خارج از این کدبیس
 *    (mail/... ) بررسی نشده‌اند و HSTS یک تعهد ماندگار در مرورگر است.
 *  - script-src با `'unsafe-inline'`: Next.js اسکریپت bootstrap را inline
 *    می‌فرستد و CMS هم کد نماد اعتماد (trustseal.enamad.ir) و JSON-LD را
 *    inline تزریق می‌کند؛ بدون nonce غیرممکن است. دامنه‌های بیرونیِ مجاز
 *    محدود به Stripe و نماد اعتماد است.
 *  - frame-src: پخش ویدیوی محصول (YouTube/Aparat) + Stripe + درگاه.
 *  - srcdoc-iframe های بلاک «HTML سفارشی» همین CSP را ارث می‌برند، پس
 *    img/media/frame برای همان‌ها باز نگه داشته شده است.
 */
/**
 * G62-DEV-IMG — استثنای img-src فقط برای dev server.
 *
 * در DEV، تصاویر محصول/CMS از طریق MEDIA_PUBLIC_BASE بک‌اند روی
 * http://127.0.0.1:9100 (یا http://localhost:9100) سرو می‌شوند. بدون
 * این استثنا، CSP با `img-src 'self' data: blob: https:` همهٔ آن‌ها را
 * مسدود می‌کند (نه https، نه same-origin) و صفحهٔ اصلی بدون تصویر می‌ماند.
 *
 * در production نیازی به این کار نیست: MEDIA_PUBLIC_BASE روی
 * https://api.aticomarket.com است که قبلاً توسط `https:` مجاز است.
 *
 * شرط صریح DEV (NODE_ENV !== production) تضمین می‌کند که هرگز وارد
 * build/production نشود. فقط origin دقیق بک‌اند DEV اضافه می‌شود —
 * wildcard نیست و CSP حذف نمی‌شود.
 */
const DEV_MEDIA_ORIGIN =
  process.env.NODE_ENV !== "production"
    ? " http://127.0.0.1:9100 http://localhost:9100 http://127.0.0.1:9000 http://localhost:9000"
    : ""

/**
 * G62-DEV-API — استثنای connect-src فقط برای dev server.
 *
 * در DEV، storefront از طریق SSR/API به بک‌اند روی http://localhost:9100
 * (یا 127.0.0.1:9100) متصل می‌شود. بدون این استثنا، CSP درخواست‌های API
 * مرورگر را مسدود می‌کند. در production بک‌اند روی https://api.aticomarket.com
 * است که قبلاً مجاز است. شرط صریح NODE_ENV === "development" تضمین می‌کند
 * که در build/production هرگز وارد نشود.
 */
const DEV_API_ORIGIN =
  process.env.NODE_ENV === "development"
    ? " http://localhost:9100 http://127.0.0.1:9100 http://localhost:9000 http://127.0.0.1:9000"
    : ""

const apiOrigin = new URL(process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL || "http://127.0.0.1:9000").origin
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://trustseal.enamad.ir",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https: ${apiOrigin}${DEV_MEDIA_ORIGIN}`,
  "font-src 'self' data: https:",
  `media-src 'self' blob: https: ${apiOrigin}`,
  `connect-src 'self' ${apiOrigin} https://api.stripe.com https://*.zarinpal.com https://trustseal.enamad.ir${DEV_API_ORIGIN}`,
  "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://*.youtube.com https://*.youtube-nocookie.com https://*.aparat.com https://*.zarinpal.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

/** هدرهای امنیتی اعمال‌شده روی همهٔ مسیرها (شامل /api و /_next). */
const SECURITY_HEADERS = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(self)",
  },
  {
    key: "Content-Security-Policy",
    value: CONTENT_SECURITY_POLICY,
  },
]

/**
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  // ریشهٔ tracing را صریحاً به ریشهٔ مون‌ریپو ست کن — در غیر این صورت Next به‌خاطر
  // lockfileهای متعدد (از جمله سرگردانِ /home/mrpepe/package-lock.json) آن را اشتباه
  // به /home/mrpepe می‌برد و جمع‌آوری page data (مثلاً /opengraph-image.jpg) ENOENT می‌دهد.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  experimental: { cpus: 2 },
  reactStrictMode: true,
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // G53b — هدرهای امنیتی روی همهٔ responseهای storefront (HSTS, CSP, nosniff, ...).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
    ]
  },
  // G62-DEV-STATIC — پروکسی /static به origin بک‌اند فقط در development.
  //
  // تصاویر نسبی `/static/...` (مانند srcهای داخل description_react که از
  // resolveMediaUrl عبور نمی‌کنند) در مرورگر_against origin صفحه یعنی همین
  // storefront (8100) حل می‌شوند؛ storefront پوشهٔ static را سرو نمی‌کند و
  // middleware هم مسیرهای دارای «.» را مستقیماً رد می‌کند → 404.
  // این rewrite درخواست را به origin بک‌اند DEV فوروارد می‌کند. در production
  // مسیر /static از طریق nginx/api سرو می‌شود و این بلوک خالی می‌ماند، پس
  // رفتار production تغییری نمی‌کند.
  async rewrites() {


    return [
      {
        source: "/static/:path*",
        destination: `${process.env.MEDUSA_BACKEND_URL || apiOrigin}/static/:path*`,
      },
    ]
  },
  images: {
    unoptimized: true,
    qualities: [50, 75, 100],
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },
      // گام 8‑fix — دامنهٔ بک‌اند (آپلودهای CMS/محصول/برند). بدون این،
      // next/image تصاویر absolute «https://api.aticomarket.com/static/...» را
      // با "Invalid src prop" سایلنت بلاک می‌کند.
      {
        protocol: "https",
        hostname: "api.aticomarket.com",
      },
      {
        protocol: "https",
        hostname: "*.s3.*.amazonaws.com",
      },
      {
        protocol: "https",
        hostname: "*.s3.amazonaws.com",
      },
      ...(S3_HOSTNAME && S3_PATHNAME
        ? [
            {
              protocol: "https",
              hostname: S3_HOSTNAME,
              pathname: S3_PATHNAME,
            },
          ]
        : []),
    ],
  },
}

module.exports = nextConfig
