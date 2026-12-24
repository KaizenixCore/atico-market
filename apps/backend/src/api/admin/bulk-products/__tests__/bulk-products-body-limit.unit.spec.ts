/**
 * G61-S3 — the JSON body limit for /admin/bulk-products/* is raised to 5mb and
 * ONLY those two matchers change.
 *
 * This is a SOURCE-level regression guard on purpose: importing middlewares.ts
 * would drag the whole app graph (content-core, the react block compiler, every
 * route middleware) into a unit run, so the guard asserts the exact additive
 * matcher lines instead — and that no other route's limit moved.
 */
import fs from "fs"
import path from "path"

const MIDDLEWARES = path.resolve(__dirname, "../../../middlewares.ts")
const source = fs.readFileSync(MIDDLEWARES, "utf8")

describe("G61-S3 — JSON body limit 5mb ONLY for /admin/bulk-products/*", () => {
  it("declares a 5mb bodyParser for both bulk-products matchers", () => {
    expect(source).toContain(
      '{ matcher: "/admin/bulk-products*", bodyParser: { sizeLimit: "5mb" } },'
    )
    expect(source).toContain(
      '{ matcher: "/admin/bulk-products/*", bodyParser: { sizeLimit: "5mb" } },'
    )
  })

  it("5mb appears on exactly those two lines — no other route changed", () => {
    const lines = source.split("\n").filter((l) => l.includes('"5mb"'))
    expect(lines).toHaveLength(2)
    expect(lines.every((l) => l.includes("/admin/bulk-products"))).toBe(true)
  })

  it("pre-existing limits are untouched (pages 1mb, suppliers 256kb)", () => {
    expect(source).toContain('{ matcher: "/admin/content/pages*", bodyParser: { sizeLimit: "1mb" } }')
    const supplierLimits = source.split("\n").filter((l) => l.includes('sizeLimit: "256kb"'))
    expect(supplierLimits).toHaveLength(2)
  })
})