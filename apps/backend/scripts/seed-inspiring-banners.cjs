/*
 * R7 — API-based seed for the inspiring_banners section.
 *
 * Reuses the admin Bearer auth + request helper from d6-def1-proof.cjs (R6).
 * PUT via the admin content API -> content.upsertSection(key) creates-or-
 * updates the row through the Medusa service (id auto-generated as hsec_*),
 * publish:true fills BOTH draft_data and published_data. No raw SQL, no
 * hand-rolled ids. Idempotent: upsert by unique key -> exactly one row.
 *
 * Guard 3: any non-2xx stops with status + body (no retry, no fallback).
 */
const fs = require("fs")

const BACKEND = "https://api.aticomarket.com"
const ADMIN_EMAIL = "superadmin@atico.com"
const ADMIN_PASS = "Admin2024!"
const BASE = "https://api.aticomarket.com"

const INSPIRING_BANNERS_DRAFT = {
  settings: { title: "بنرهای الهام‌بخش", subtitle: "", layout: "2-up" },
  items: [
    {
      id: "banner-kitchen",
      title: "آشپزخانه‌ای برای لحظه‌های ماندگار",
      subtitle: "محصولات پخت‌وپز با کیفیت بالا",
      cta: { label: "مشاهده و خرید", href: "/categories/kitchen", newTab: false },
      image: { url: BASE + "/static/1788500000001-banner-kitchen.jpeg", alt: "آشپزخانه مدرن با لوازم آتیکو" },
      scrim: "auto",
      text_align: "start",
      isActive: true,
      sort_order: 0,
    },
    {
      id: "banner-smart-home",
      title: "فناوری، آرامش و زیبایی در خانه",
      subtitle: "انتخابی هوشمند برای زندگی بهتر",
      cta: { label: "مشاهده و خرید", href: "/categories/smart-home", newTab: false },
      image: { url: BASE + "/static/1788500000002-banner-smarthome.jpeg", alt: "خانهٔ هوشمند" },
      scrim: "auto",
      text_align: "start",
      isActive: true,
      sort_order: 1,
    },
  ],
}

async function adminJson(path, method, body, token) {
  const res = await fetch(BACKEND + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  // Guard 3 — non-2xx is information, not an obstacle: stop and paste.
  if (!res.ok) {
    throw new Error(path + " -> HTTP " + res.status + " BODY: " + text.slice(0, 500))
  }
  let json = {}
  try { json = JSON.parse(text) } catch { /* non-JSON ok */ }
  return json
}

async function login() {
  const res = await fetch(BACKEND + "/auth/user/emailpass", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASS }),
  })
  const { token } = await res.json()
  if (!token) throw new Error("NO_TOKEN")
  return token
}

;(async () => {
  const token = await login()
  console.log("AUTH ok")

  const insp = await adminJson(
    "/admin/content/home/inspiring-banners",
    "PUT",
    { draft: INSPIRING_BANNERS_DRAFT, publish: true },
    token
  )
  console.log("PUT inspiring_banners OK:", JSON.stringify(insp))

  console.log("SEED_DONE")
})().catch((e) => { console.error("ERR", e.message); process.exit(1) })