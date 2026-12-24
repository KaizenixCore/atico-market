import { defineConfig, loadEnv } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import path from "node:path"

/**
 * G53b — Security hardening headers for the admin panel.
 *
 * پنل با `vite preview` (PM2: atico-admin → panel.aticomarket.com) سرو می‌شود؛
 * معادل فایل next.config در این استک، `preview.headers` است.
 *
 * نکتهٔ مهم دربارهٔ CSP: پیش‌نمایش ویرایشگر «کد-محور» و بلاک‌های HTML سفارشی
 * داخل <iframe srcDoc sandbox> رندر می‌شوند و طبق spec، CSP سند والد به
 * srcdoc ارث می‌رسد. بنابراین:
 *   • script-src/style-src با 'unsafe-inline' باز است (وگرنه پیش‌نمایش می‌شکند)
 *   • frame-src برای امبدهای یوتیوب/آپارات باز است
 *   • img/media از هر مبدأ https مجاز است (رسانهٔ API + S3)
 * ولی هیچ مبدأ اسکریپت بیرونی مجاز نیست، object/embed بسته است و
 * frame-ancestors=none جلوی clickjacking پنل را می‌گیرد.
 */
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://api.aticomarket.com",
  "frame-src 'self' https://*.youtube.com https://*.youtube-nocookie.com https://*.aparat.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
]

const CONTENT_SECURITY_POLICY = CSP_DIRECTIVES.join("; ")

/**
 * G61-S4c-B2d-A — مسیر پایهٔ امنیتی پنل، مشابه APP_BASENAME در
 * src/lib/routes-paths.ts. فقط dev server از این base استفاده می‌کند تا
 * فایل‌های استاتیک (مانند فونت) زیر همان پیشوندی سرو شوند که
 * BrowserRouter انتظار دارد. production همچنان از base پیش‌فرض "/" استفاده
 * می‌کند، چون nginx پیشوند /atico-secure-2026 را strip کرده و به
 * vite preview پاس می‌دهد.
 */
const DEV_ADMIN_BASE = "/atico-secure-2026/"

const SECURITY_HEADERS: Record<string, string> = {
  // سایت/پنل فقط روی HTTPS سرو می‌شود (nginx + Certbot، ریدایرکت 80→443).
  // includeSubDomains عمداً اضافه نشد تا ساب‌دامین‌های بررسی‌نشده نشکنند.
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
}

/**
 * G62-DEV-CSP — فقط برای dev server واقعی: مبدأ بک‌اند DEV را به
 * connect-src اضافه می‌کند تا درخواست ورود به localhost:9100 مسدود نشود.
 *
 * توجه: برای تمایز dev server از `vite preview` (که پنل production را سرو
 * می‌کند) بررسی command به‌تنهایی کافی نیست، زیرا هر دو "serve" هستند.
 * طبق Vite 7.3.2 (resolveConfig در node_modules/vite/dist/node/chunks/config.js):
 *   • `vite`         → command="serve", mode="development", isPreview=false
 *   • `vite preview` → command="serve", mode="production",  isPreview=true
 *   • `vite build`   → command="build",  mode="production",  isPreview=false
 * بنابراین شرط صریح dev server برابر است با:
 *   command === "serve" && mode === "development" && !isPreview
 *
 * لایهٔ دوم محافظت: حتی در dev، استثنا فقط زمانی افزوده می‌شود که مبدأ
 * حل‌شده از VITE_MEDUSA_BACKEND_URL یک loopback محلی (localhost یا
 * 127.0.0.1) باشد. ساخت production با VITE_MEDUSA_BACKEND_URL=https://
 * api.aticomarket.com هرگز localhost نمی‌دهد، و کد مسیر build/preview از
 * اساس این تابع را صدا نمی‌زند. CSP نسخه production دست‌نخورده می‌ماند.
 */
function buildDevSecurityHeaders(envDir: string, mode: string): Record<string, string> {
  const env = loadEnv(mode, envDir, "VITE_")
  const backendUrl = env.VITE_MEDUSA_BACKEND_URL
  if (!backendUrl) return SECURITY_HEADERS

  let origin: string
  try {
    origin = new URL(backendUrl).origin
  } catch {
    return SECURITY_HEADERS
  }

  const isLoopback = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  if (!isLoopback) return SECURITY_HEADERS

  // G62-DEV-CSP-b — در DEV، connect-src جایگزین (نه الحاق) می‌شود تا هیچ
  // مبدأ تولیدی (api.aticomarket.com در CSP_DIRECTIVES) در dev فعال نباشد.
  //   connect-src 'self' <origin بک‌اند DEV> <ws/wss هم‌مبدا برای HMR>
  // 'self' در spec شامل ws/wss هم‌مبدا است، ولی چون dev server هم از طریق
  // 127.0.0.1 و هم localhost قابل دسترسی است، هر دو شکل صریح (بدون wildcard)
  // ذکر می‌شوند. پورت dev admin طبق ecosystem.config.cjs برابر 3100 است
  // (از CLI override می‌شود، نه از server.port این فایل).
  const DEV_ADMIN_PORT = 3100
  const hmrSources = [
    `ws://127.0.0.1:${DEV_ADMIN_PORT}`,
    `wss://127.0.0.1:${DEV_ADMIN_PORT}`,
    `ws://localhost:${DEV_ADMIN_PORT}`,
    `wss://localhost:${DEV_ADMIN_PORT}`,
  ]
  const csp = CSP_DIRECTIVES.map((directive) => {
    if (directive.startsWith("connect-src ")) {
      return `connect-src 'self' ${origin} ${hmrSources.join(" ")}`
    }
    if (directive.startsWith("img-src ")) {
      return `${directive} ${origin}`
    }
    return directive
  }).join("; ")

  return { ...SECURITY_HEADERS, "Content-Security-Policy": csp }
}

export default defineConfig(({ command, mode, isPreview }) => {
  const isDevServer = command === "serve" && mode === "development" && !isPreview

  return {
    plugins: [react(), tailwindcss()],
    base: isDevServer ? DEV_ADMIN_BASE : "/",
    server: {
      host: true,
      port: 3001,
      allowedHosts: ['panel.aticomarket.com'],
      headers: isDevServer ? buildDevSecurityHeaders(__dirname, mode) : SECURITY_HEADERS,
      ...(isDevServer && {
        proxy: {
          '/admin': { target: 'http://127.0.0.1:9000', changeOrigin: true },
          '/auth': { target: 'http://127.0.0.1:9000', changeOrigin: true },
          '/store': { target: 'http://127.0.0.1:9000', changeOrigin: true },
        },
      }),
    },
    preview: {
      host: true,
      allowedHosts: ['panel.aticomarket.com'],
      // production: CSP و سایر هدرها دقیقاً مانند قبل، بدون استثنای localhost.
      headers: SECURITY_HEADERS,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      dedupe: ["react", "react-dom"],
    },
  }
})
