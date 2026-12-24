/**
 * G59-D — sale-window unit spec.
 *
 * Covers the PURE helpers introduced by G59-D:
 *   - resolveWindowWrite (lib/sale-price-writer): opt-in exact window write
 *   - validateWindow      (api/admin/product-pricing/helpers): ISO + end>start
 *   - resolveSaleChipState (api/admin/product-pricing/helpers): 3-state chip
 * Run with TEST_TYPE=unit jest.
 */
import { resolveWindowWrite } from "../../../lib/sale-price-writer"
import { validateWindow, resolveSaleChipState } from "../../../api/admin/product-pricing/helpers"

const EXISTING = { starts_at: "2026-01-01T00:00:00.000Z", ends_at: "2026-01-10T00:00:00.000Z" }

describe("resolveWindowWrite (G59-D, opt-in)", () => {
  it("replaceWindow=false + no dates keeps the existing window (legacy behaviour)", () => {
    expect(resolveWindowWrite(false, undefined, undefined, EXISTING)).toEqual(EXISTING)
    expect(resolveWindowWrite(false, null, null, EXISTING)).toEqual(EXISTING)
  })

  it("replaceWindow=false + dates only sets the provided end (legacy truthy filter)", () => {
    expect(resolveWindowWrite(false, undefined, "2026-02-01T00:00:00.000Z", EXISTING)).toEqual({
      starts_at: EXISTING.starts_at,
      ends_at: "2026-02-01T00:00:00.000Z",
    })
  })

  it("replaceWindow=true adopts the exact window", () => {
    expect(
      resolveWindowWrite(true, "2026-03-01T00:00:00.000Z", "2026-03-08T00:00:00.000Z", EXISTING)
    ).toEqual({
      starts_at: "2026-03-01T00:00:00.000Z",
      ends_at: "2026-03-08T00:00:00.000Z",
    })
  })

  it("replaceWindow=true with nulls CLEARS an existing window", () => {
    expect(resolveWindowWrite(true, null, null, EXISTING)).toEqual({
      starts_at: null,
      ends_at: null,
    })
  })
})

describe("validateWindow (G59-D)", () => {
  it("accepts nulls (no limit) and valid ISO", () => {
    expect(validateWindow(null, null)).toEqual({ ok: true })
    expect(validateWindow(undefined, undefined)).toEqual({ ok: true })
    expect(validateWindow("2026-03-01T00:00:00.000Z", null)).toEqual({ ok: true })
  })

  it("rejects an invalid ISO string", () => {
    const r = validateWindow("not-a-date", null)
    expect(r.ok).toBe(false)
  })

  it("rejects end <= start", () => {
    const r = validateWindow("2026-03-08T00:00:00.000Z", "2026-03-01T00:00:00.000Z")
    expect(r.ok).toBe(false)
    const same = validateWindow("2026-03-01T00:00:00.000Z", "2026-03-01T00:00:00.000Z")
    expect(same.ok).toBe(false)
  })

  it("accepts end > start", () => {
    expect(
      validateWindow("2026-03-01T00:00:00.000Z", "2026-03-08T00:00:00.000Z")
    ).toEqual({ ok: true })
  })
})

describe("resolveSaleChipState (G59-D 3-state chip)", () => {
  const now = Date.parse("2026-10-01T00:00:00.000Z")
  const day = 86400000

  it("drift -> pending (amber) — regardless of the window", () => {
    expect(resolveSaleChipState({ driftAny: true, startsAtMs: null, nowMs: now })).toBe("pending")
    expect(
      resolveSaleChipState({ driftAny: true, startsAtMs: now + day, nowMs: now })
    ).toBe("pending")
    expect(
      resolveSaleChipState({ driftAny: true, startsAtMs: now - day, nowMs: now })
    ).toBe("pending")
  })

  it("no drift + future start -> scheduled (blue)", () => {
    expect(
      resolveSaleChipState({ driftAny: false, startsAtMs: now + day, nowMs: now })
    ).toBe("scheduled")
  })

  it("no drift + active/past/empty window -> applied (green)", () => {
    expect(
      resolveSaleChipState({ driftAny: false, startsAtMs: now - day, nowMs: now })
    ).toBe("applied")
    expect(resolveSaleChipState({ driftAny: false, startsAtMs: null, nowMs: now })).toBe(
      "applied"
    )
    // exactly-now start is not "in the future" -> applied
    expect(resolveSaleChipState({ driftAny: false, startsAtMs: now, nowMs: now })).toBe(
      "applied"
    )
  })
})
