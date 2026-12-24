/*
 * R7 PROOF — nested keys survive save-draft AND publish (D1 lesson),
 * and ZWNJ (نیمفاصله U+200C) round-trips byte-identical through
 * save -> publish -> rendered HTML.
 *
 * Flow: snapshot -> PUT save -> DB readback -> PUT publish -> DB readback
 *       -> storefront HTML ZWNJ check -> DB restore.
 * Self-logs to /tmp/r7-persist-out.txt. ASCII-only source.
 */
const fs = require("fs")
const { Client } = require("/opt/atico/my-medusa-store/node_modules/pg")

const OUT_FILE = "/tmp/r7-persist-out.txt"
const BACKEND = "https://api.aticomarket.com"
const ADMIN_EMAIL = "superadmin@atico.com"
const ADMIN_PASS = "Admin2024!"
const ZWNJ = "\u200c"
const SUB = "\u0627\u0646\u062a\u062e\u0627\u0628\u06cc" + ZWNJ + "\u0647\u0648\u0634\u0645\u0646\u062f" + ZWNJ + "\u0628\u0631\u0627\u06cc" + ZWNJ + "\u0632\u0646\u062f\u06af\u06cc" + ZWNJ + "\u0628\u0647\u062a\u0631 R7ZWNJ7Z"

const TEST_DRAFT = {
  settings: { title: "\u0628\u0646\u0631\u0647\u0627\u06cc \u0627\u0644\u0647\u0627\u0645\u200c\u0628\u062e\u0634", subtitle: "", layout: "2-up" },
  items: [
    {
      id: "banner-proof",
      title: "\u0639\u0646\u0648\u0627\u0646 \u0622\u0632\u0645\u0627\u06cc\u0634\u06cc \u0628\u0631\u0627\u06cc \u0627\u062b\u0628\u0627\u062a \u0645\u0627\u0646\u062f\u06af\u0627\u0631\u06cc",
      subtitle: SUB,
      cta: { label: "\u0645\u0634\u0627\u0647\u062f\u0647 \u0648 \u062e\u0631\u06cc\u062f", href: "/categories/kitchen", newTab: false },
      image: { url: BACKEND + "/static/1788500000001-banner-kitchen.jpeg", alt: "\u0622\u0634\u067e\u0632\u062e\u0627\u0646\u0647 \u0627\u062b\u0628\u0627\u062a" },
      scrim: "dark",
      text_align: "center",
      isActive: true,
      sort_order: 5,
    },
  ],
}

function log(m) { fs.appendFileSync(OUT_FILE, String(m) + "\n") }

function envDbUrl() {
  const txt = fs.readFileSync("/opt/atico/my-medusa-store/apps/backend/.env", "utf8")
  for (const line of txt.split("\n")) if (line.startsWith("DATABASE_URL=")) return line.slice(13).trim()
  return ""
}

async function adminJson(path, method, body, token) {
  const res = await fetch(BACKEND + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  if (!res.ok) throw new Error(path + " -> HTTP " + res.status + " BODY: " + text.slice(0, 400))
  let json = {}
  try { json = JSON.parse(text) } catch { /* ok */ }
  return json
}
;(async () => {
  fs.writeFileSync(OUT_FILE, "")

  const c = new Client({ connectionString: envDbUrl() })
  await c.connect()
  const snap = await c.query("SELECT id, status, draft_data, published_data, published_at FROM homepage_section WHERE key = $1", ["inspiring_banners"])
  const row = snap.rows[0]
  if (!row) throw new Error("NO inspiring_banners ROW")
  await c.end()
  fs.writeFileSync("/tmp/r7-ib-snapshot.json", JSON.stringify(row))

  const login = await fetch(BACKEND + "/auth/user/emailpass", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASS }),
  })
  const { token } = await login.json()
  if (!token) throw new Error("NO_TOKEN")
  log("AUTH ok")

  await adminJson("/admin/content/home/inspiring-banners", "PUT", { draft: TEST_DRAFT, publish: false }, token)
  log("SAVE_DRAFT_OK")

  const c2 = new Client({ connectionString: envDbUrl() })
  await c2.connect()
  const d = await c2.query("SELECT draft_data FROM homepage_section WHERE key = $1", ["inspiring_banners"])
  log("DRAFT_ITEMS0 " + JSON.stringify(d.rows[0].draft_data.items[0]))
  await c2.end()

  await adminJson("/admin/content/home/inspiring-banners", "PUT", { draft: TEST_DRAFT, publish: true }, token)
  log("PUBLISH_OK")

  const c3 = new Client({ connectionString: envDbUrl() })
  await c3.connect()
  const p = await c3.query("SELECT published_data FROM homepage_section WHERE key = $1", ["inspiring_banners"])
  log("PUBLISHED_ITEMS0 " + JSON.stringify(p.rows[0].published_data.items[0]))
  await c3.end()

  log("waiting 65s for ISR...")
  await new Promise((r) => setTimeout(r, 65000))
  const html = await (await fetch("http://127.0.0.1:8000/ir", { headers: { "Accept-Encoding": "identity" } })).text()
  const idx = html.indexOf(SUB)
  log("HTML_HAS_EXACT_SUBSTRING " + (idx >= 0))
  if (idx >= 0) log("HTML_SNIPPET " + JSON.stringify(html.slice(idx, idx + 60)))

  const c4 = new Client({ connectionString: envDbUrl() })
  await c4.connect()
  const chk = await c4.query("SELECT published_data->'items'->0->>'subtitle' AS sub FROM homepage_section WHERE key = $1", ["inspiring_banners"])
  log("DB_SUBTITLE_EQUALS_SUB " + (chk.rows[0].sub === SUB ? "TRUE" : "FALSE " + JSON.stringify(chk.rows[0].sub)))
  await c4.end()

  const c5 = new Client({ connectionString: envDbUrl() })
  await c5.connect()
  const snap2 = JSON.parse(fs.readFileSync("/tmp/r7-ib-snapshot.json", "utf8"))
  await c5.query(
    "UPDATE homepage_section SET status=$1, draft_data=$2, published_data=$3, published_at=$4 WHERE key=$5",
    [snap2.status, snap2.draft_data, snap2.published_data, snap2.published_at, "inspiring_banners"]
  )
  await c5.end()
  log("RESTORED")
  log("DONE")
})().catch(async (e) => {
  fs.appendFileSync(OUT_FILE, "ERR " + e.message + "\n")
  try {
    const c = new Client({ connectionString: envDbUrl() })
    await c.connect()
    const snap2 = JSON.parse(fs.readFileSync("/tmp/r7-ib-snapshot.json", "utf8"))
    await c.query("UPDATE homepage_section SET status=$1, draft_data=$2, published_data=$3, published_at=$4 WHERE key=$5", [snap2.status, snap2.draft_data, snap2.published_data, snap2.published_at, "inspiring_banners"])
    await c.end()
    fs.appendFileSync(OUT_FILE, "RESTORED_ON_ERROR\n")
  } catch (e2) { fs.appendFileSync(OUT_FILE, "RESTORE_ERR " + e2.message + "\n") }
  process.exit(1)
})