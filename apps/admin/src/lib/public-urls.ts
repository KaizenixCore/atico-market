// PROD-HOTFIX-1 (P2) — single source of truth for the admin's public origins.
// Vite inlines import.meta.env at build time; the production .env sets
// VITE_MEDUSA_BACKEND_URL to https://api.aticomarket.com. The fallback can
// never emit localhost in a production build (import.meta.env.PROD).

export function getAdminBackendUrl(): string {
  // Dev: درخواست‌ها به همان origin (پورت 3100) می‌روند و Vite
  // server.proxy مسیرهای /admin، /auth، /store را به بک‌اند 9100 می‌فرستد.
  if (!import.meta.env.PROD) return ''

  const v = import.meta.env.VITE_MEDUSA_BACKEND_URL
  return String(v || 'https://api.aticomarket.com').replace(/\/+$/, '')
}