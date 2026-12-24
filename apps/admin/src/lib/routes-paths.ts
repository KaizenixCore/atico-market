/**
 * G60-B2 — SINGLE SOURCE OF TRUTH for admin in-app routes.
 *
 * The panel is mounted under a router basename (see src/App.tsx), therefore:
 *   • react-router values (<Route path>, <NavLink to>, <Link to>) take ROUTES.*
 *     directly — react-router prepends the basename itself;
 *   • any RAW browser URL (window.open / location.assign) MUST go through
 *     absoluteUrl(), otherwise it lands OUTSIDE the basename and the SPA shows
 *     the not-found page (this was the «مدیریت تامین‌کننده‌ها» bug).
 *
 * Rotating the panel's secret path is now a one-line change (APP_BASENAME).
 */
export const APP_BASENAME = '/atico-secure-2026';

/** Basename-relative paths — feed these to <Route path>, <NavLink to>, <Link to>. */
export const ROUTES = {
  suppliers: '/suppliers',
  chatbot: '/chat-preview',
} as const;

/** <Route path="…"> expects no leading slash. */
export const routePath = (p: string) => p.replace(/^\//, '');

/** Absolute, origin-qualified URL (basename + path) for new tabs / raw navigation. */
export function absoluteUrl(path: string, origin?: string): string {
  const o = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const base = APP_BASENAME.replace(/\/+$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${o}${base}${p}`;
}
