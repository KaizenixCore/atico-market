// Executed from stdin in the existing container, including older installer images.
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const root = path.join(process.env.XDG_DATA_HOME, "atico-market/source")
const marker = path.join(process.env.XDG_STATE_HOME, "atico-market/container-ready")
const { findInstallation, removalPlan } = await import(pathToFileURL(path.join(root, "deploy/installer/maintenance.mjs")))
const installation = findInstallation(root)
const { state } = installation
const plan = removalPlan(installation)
if (process.env.ATICO_HOST_NGINX !== "1" || !plan.hostNginxId || !plan.config) {
  throw new Error("مرحلهٔ ایجاد تنظیمات دامنهٔ این نصب روی کانتینر کامل نشده است.")
}

if (process.argv[2] === "describe") {
  console.log([state.installId, state.domain, state.adminDomain || "", state.https ? 1 : 0].join("\n"))
} else if (process.argv[2] === "assets") {
  // Older Vite builds emitted root-relative entry points outside the panel vhost.
  const index = path.join(root, "apps/admin/dist/index.html")
  const html = fs.readFileSync(index, "utf8")
  const fixed = html.replace(/(src|href)="\/(assets\/[\w.-]+\.(?:js|css))"/g, (_, attr, file) => {
    fs.accessSync(path.join(path.dirname(index), file))
    return `${attr}="/atico-secure-2026/${file}"`
  })
  if (fixed !== html) {
    fs.writeFileSync(index + ".atico-tmp", fixed, {mode: 0o644})
    fs.renameSync(index + ".atico-tmp", index)
  }
} else if (process.argv[2] === "complete") {
  for (const address of ["9000/health", "8000/ir", "3001/atico-secure-2026/login"]) {
    const response = await fetch("http://127.0.0.1:" + address, {signal: AbortSignal.timeout(15000)})
    if (!response.ok) throw new Error("سرویس آماده نیست: " + address)
    await response.body?.cancel()
  }
  if (state.seed) {
    const env = fs.readFileSync(path.join(root, "apps/storefront/.env.local"), "utf8")
    const key = env.match(/^NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=(.+)$/m)?.[1]?.trim()
    const res = await fetch("http://127.0.0.1:9000/store/products?limit=1", {
      headers: {"x-publishable-api-key": key || ""}, signal: AbortSignal.timeout(10000),
    })
    if (!res.ok || !(await res.json()).products?.length) throw new Error("کاتالوگ فروشگاه آماده نیست.")
  }
  if (!fs.existsSync(marker)) fs.writeFileSync(marker, "", {flag: "wx", mode: 0o600})
} else {
  throw new Error("عملیات بازیابی ناشناخته است.")
}
