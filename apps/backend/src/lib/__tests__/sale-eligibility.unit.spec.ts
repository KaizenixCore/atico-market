import { computeSaleEligibility } from "../sale-eligibility"

describe("computeSaleEligibility (C5.1)", () => {
  const NOW = new Date("2026-08-18T12:00:00.000Z")
  const iso = (date: Date) => date.toISOString()

  const inPast = new Date("2026-08-01T00:00:00.000Z")
  const inFuture = new Date("2026-09-01T00:00:00.000Z")
  const exactlyNow = new Date(NOW.getTime())

  it("active sale inside the date range is configured and effective", () => {
    const r = computeSaleEligibility({
      status: "active",
      starts_at: iso(inPast),
      ends_at: iso(inFuture),
      now: NOW,
    })
    expect(r).toEqual({
      configured: true,
      effective: true,
      scheduled: false,
      expired: false,
    })
  })

  it("future scheduled sale is configured but not effective", () => {
    const r = computeSaleEligibility({
      status: "active",
      starts_at: iso(inFuture),
      ends_at: iso(new Date("2026-10-01T00:00:00.000Z")),
      now: NOW,
    })
    expect(r.configured).toBe(true)
    expect(r.effective).toBe(false)
    expect(r.scheduled).toBe(true)
    expect(r.expired).toBe(false)
  })

  it("expired sale is configured but not effective and flagged expired", () => {
    const r = computeSaleEligibility({
      status: "active",
      starts_at: iso(new Date("2026-07-01T00:00:00.000Z")),
      ends_at: iso(new Date("2026-08-01T00:00:00.000Z")),
      now: NOW,
    })
    expect(r.configured).toBe(true)
    expect(r.effective).toBe(false)
    expect(r.scheduled).toBe(false)
    expect(r.expired).toBe(true)
  })

  it("exact start boundary (starts_at === now) is effective", () => {
    const r = computeSaleEligibility({
      status: "active",
      starts_at: iso(exactlyNow),
      ends_at: iso(inFuture),
      now: NOW,
    })
    expect(r.effective).toBe(true)
    expect(r.scheduled).toBe(false)
  })

  it("exact end boundary (ends_at === now) is still effective", () => {
    const r = computeSaleEligibility({
      status: "active",
      starts_at: iso(inPast),
      ends_at: iso(exactlyNow),
      now: NOW,
    })
    expect(r.effective).toBe(true)
    expect(r.expired).toBe(false)
  })

  it("draft/disabled sale is neither configured nor effective", () => {
    const r = computeSaleEligibility({
      status: "draft",
      starts_at: iso(inPast),
      ends_at: iso(inFuture),
      now: NOW,
    })
    expect(r).toEqual({
      configured: false,
      effective: false,
      scheduled: false,
      expired: false,
    })
  })

  it("missing dates are open-ended and therefore effective", () => {
    const r = computeSaleEligibility({ status: "active", now: NOW })
    expect(r.effective).toBe(true)
    expect(r.scheduled).toBe(false)
    expect(r.expired).toBe(false)
  })

  it("missing ends_at with future starts_at is scheduled, not effective", () => {
    const r = computeSaleEligibility({
      status: "active",
      starts_at: iso(inFuture),
      now: NOW,
    })
    expect(r.scheduled).toBe(true)
    expect(r.effective).toBe(false)
  })

  it("unparseable dates are treated as open-ended (no throw)", () => {
    const r = computeSaleEligibility({
      status: "active",
      starts_at: "not-a-date",
      ends_at: "also-bad",
      now: NOW,
    })
    expect(r.effective).toBe(true)
  })
})
