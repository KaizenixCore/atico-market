import {
  isShippingOptionEligible,
  SHIPPING_MIN_AMOUNT_REASON,
  SHIPPING_NOT_ACTIVE_REASON,
  SHIPPING_PROVINCE_REASON,
} from "../shipping-eligibility"

describe("isShippingOptionEligible (G62-SHIP-1)", () => {
  const eligible = (o?: any, ctx?: any) =>
    isShippingOptionEligible(o, ctx)

  it("metadata ناموجود (undefined) → فعال امن", () => {
    expect(eligible(undefined)).toEqual({ ok: true, reason: "ok" })
  })

  it("metadata null → فعال امن", () => {
    expect(eligible({ metadata: null })).toEqual({ ok: true, reason: "ok" })
  })

  it("metadata خراب (استرینگ/آرایه) → فعال امن بدون throw", () => {
    expect(eligible({ metadata: "corrupt" }).ok).toBe(true)
    expect(eligible({ metadata: [1, 2] }).ok).toBe(true)
  })

  it("is_active=false → رد با دلیل غیرفعال", () => {
    const r = eligible({ metadata: { is_active: false } })
    expect(r.ok).toBe(false)
    expect(r.reason).toBe(SHIPPING_NOT_ACTIVE_REASON)
  })

  it("is_active=\"false\" (رشته) → رد", () => {
    expect(eligible({ metadata: { is_active: "false" } }).ok).toBe(false)
  })

  it("is_active=true / \"true\" / missing → فعال", () => {
    expect(eligible({ metadata: { is_active: true } }).ok).toBe(true)
    expect(eligible({ metadata: { is_active: "true" } }).ok).toBe(true)
    expect(eligible({ metadata: {} }).ok).toBe(true)
  })

  it("استان مجاز شامل province → قبول", () => {
    const r = eligible(
      { metadata: { applicable_provinces: ["تهران", "اصفهان"] } },
      { province: "اصفهان" }
    )
    expect(r).toEqual({ ok: true, reason: "ok" })
  })

  it("استان غیرمجاز → رد با دلیل استان", () => {
    const r = eligible(
      { metadata: { applicable_provinces: ["تهران"] } },
      { province: "گیلان" }
    )
    expect(r.ok).toBe(false)
    expect(r.reason).toBe(SHIPPING_PROVINCE_REASON)
  })

  it("آرایهٔ استان خالی → همه استان‌ها مجاز", () => {
    expect(
      eligible({ metadata: { applicable_provinces: [] } }, { province: "گیلان" }).ok
    ).toBe(true)
  })

  it("province نامشخص (undefined/null/خالی) با استان‌های محدود → فیلتر اعمال نمی‌شود", () => {
    const opt = { metadata: { applicable_provinces: ["تهران"] } }
    expect(eligible(opt, {}).ok).toBe(true)
    expect(eligible(opt, { province: null }).ok).toBe(true)
    expect(eligible(opt, { province: "  " }).ok).toBe(true)
  })

  it("حداقل مبلغ: cartTotal کمتر از min → رد", () => {
    const r = eligible(
      { metadata: { min_cart_amount: 500000 } },
      { cartTotal: 499999 }
    )
    expect(r.ok).toBe(false)
    expect(r.reason).toBe(SHIPPING_MIN_AMOUNT_REASON)
  })

  it("حداقل مبلغ: cartTotal برابر min → قبول", () => {
    expect(
      eligible({ metadata: { min_cart_amount: 500000 } }, { cartTotal: 500000 }).ok
    ).toBe(true)
  })

  it("حداقل مبلغ: cartTotal بیشتر از min → قبول", () => {
    expect(
      eligible({ metadata: { min_cart_amount: 500000 } }, { cartTotal: 750000 }).ok
    ).toBe(true)
  })

  it("حداقل مبلغ با cartTotal نامشخص (null/undefined) → بلاک نمی‌کنیم", () => {
    const opt = { metadata: { min_cart_amount: 500000 } }
    expect(eligible(opt, {}).ok).toBe(true)
    expect(eligible(opt, { cartTotal: null }).ok).toBe(true)
    expect(eligible(opt, { cartTotal: undefined }).ok).toBe(true)
  })

  it("min_cart_amount به‌صورت رشتی معتبر (ریال) هم خوانده می‌شود", () => {
    expect(
      eligible({ metadata: { min_cart_amount: "500000" } }, { cartTotal: 499999 }).ok
    ).toBe(false)
  })

  it("ترکیب: استان مجاز + حداقل مبلغ برآورده + فعال → قبول", () => {
    const r = eligible(
      {
        metadata: {
          is_active: true,
          applicable_provinces: ["تهران"],
          min_cart_amount: 200000,
        },
      },
      { province: "تهران", cartTotal: 300000 }
    )
    expect(r).toEqual({ ok: true, reason: "ok" })
  })

  it("ترکیب: فعال ولی استان غیرمجاز → رد (حتی با حداقل مبلغ برآورده)", () => {
    const r = eligible(
      {
        metadata: {
          is_active: true,
          applicable_provinces: ["تهران"],
          min_cart_amount: 100000,
        },
      },
      { province: "فارس", cartTotal: 900000 }
    )
    expect(r.ok).toBe(false)
    expect(r.reason).toBe(SHIPPING_PROVINCE_REASON)
  })
})