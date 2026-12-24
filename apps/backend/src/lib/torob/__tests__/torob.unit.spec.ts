/**
 * G63-TOROB-1 — تست‌های واحد ماژول ترب (بدون DB؛ فقط توابع خالص + JWT).
 */
import { createPublicKey, generateKeyPairSync, sign } from "crypto"
import { verifyTorobTokenWithKey, evaluateTorobRequest } from "../jwt"
import {
  toToman,
  type TorobConfig,
  getTorobJwtMode,
  getTorobJwtAud,
  getTorobJwtPublicKey,
  TOROB_PUBLIC_KEY_PEM,
} from "../config"
import {
  parseTorobRequestBody,
  parsePageUrl,
  flattenFeedEntries,
  sortFeedEntries,
  mapVariantToTorobProduct,
  variantIsAvailable,
} from "../feed"

const b64u = (buf: Buffer) => buf.toString("base64url")

interface KeyPair {
  publicKey: string
  privateKey: import("crypto").KeyObject
}

function makeKeyPair(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519")
  return {
    publicKey: publicKey.export({ type: "spki", format: "pem" }) as string,
    privateKey,
  }
}

function buildJwt(
  pair: KeyPair,
  claims: Record<string, unknown>,
  headerOverrides: Record<string, unknown> = {}
): string {
  const header = { alg: "EdDSA", typ: "JWT", v: 1, ...headerOverrides }
  const payload = { aud: "api.aticomarket.com", ...claims }
  const data = `${b64u(Buffer.from(JSON.stringify(header)))}.${b64u(
    Buffer.from(JSON.stringify(payload))
  )}`
  const sig = sign(null, Buffer.from(data, "utf8"), pair.privateKey)
  return `${data}.${b64u(sig)}`
}

const CONFIG: TorobConfig = {
  price_unit: "rial",
  api_hostname: "api.aticomarket.com",
  storefront_url: "https://aticomarket.com",
  product_path_prefix: "/ir/products/",
  seller_name: "آتیکو",
  seller_city: "تهران",
}

describe("torob بدنهٔ درخواست", () => {
  it("body خالی → error", () => {
    const res = parseTorobRequestBody({})
    expect(res.error).toBeTruthy()
  })

  it("page بدون sort → error sort parameter is not provided", () => {
    const res = parseTorobRequestBody({ page: 1 })
    expect(res.error).toBe("sort parameter is not provided")
  })

  it("cursor معتبر → mode=cursor", () => {
    const res = parseTorobRequestBody({ cursor: "variant_x", sort: "product_id_desc" })
    expect(res.mode).toBe("cursor")
    expect(res.error).toBeUndefined()
  })

  it("cursor همراه page → error", () => {
    const res = parseTorobRequestBody({ cursor: "variant_x", sort: "product_id_desc", page: 1 })
    expect(res.error).toBe("cursor mode must not include page, limit or size")
  })

  it("page_urls معتبر → mode=page_urls با ۱-۱۰۰ رشته", () => {
    const ok = parseTorobRequestBody({ page_urls: ["https://aticomarket.com/ir/products/a"] })
    expect(ok.mode).toBe("page_urls")
    expect(ok.error).toBeUndefined()
    const bad = parseTorobRequestBody({ page_urls: [] })
    expect(bad.error).toBeTruthy()
  })
})

describe("torob پارس URL", () => {
  it("handle + v_id", () => {
    expect(parsePageUrl("https://aticomarket.com/ir/products/zibapu?v_id=variant_1")).toEqual({
      handle: "zibapu",
      v_id: "variant_1",
    })
  })
  it("بدون v_id", () => {
    expect(parsePageUrl("https://aticomarket.com/ir/products/zibapu")).toEqual({
      handle: "zibapu",
    })
  })
  it("URL نامعتبر → null", () => {
    expect(parsePageUrl("not a url")).toBeNull()
    expect(parsePageUrl("https://aticomarket.com/foo/bar")).toBeNull()
  })
})

describe("torob نگاشت و فلَت واریانت‌ها", () => {
  it("محصول حذفی/draft در فید نمی‌آید", () => {
    const rows: any[] = [
      { id: "prod_p", status: "published", variants: [{ id: "v1" }] },
      { id: "prod_d", status: "draft", variants: [{ id: "v2" }] },
      { id: "prod_x", status: "published", deleted_at: "2026-01-01T00:00:00.000Z", variants: [{ id: "v3" }] },
    ]
    const ids = flattenFeedEntries(rows).map((e) => e.variant.id)
    expect(ids).toEqual(["v1"])
  })

  it("تغییر واحد قیمت (rial → تومن) بدون تقسیم مضاعف", () => {
    expect(toToman(6500000, "rial")).toBe(650000)
    expect(toToman(650000, "toman")).toBe(650000)
    expect(toToman(650005, "rial")).toBe(65001)
    expect(toToman(0, "rial")).toBe(0)
    expect(toToman(Number.NaN, "rial")).toBe(0)
  })

  it("واریانت ناموجود → availability=false", () => {
    expect(variantIsAvailable({ manage_inventory: false })).toBe(true)
    expect(variantIsAvailable({ allow_backorder: true })).toBe(true)
    expect(variantIsAvailable({ manage_inventory: true, inventory_quantity: 3 })).toBe(true)
    expect(variantIsAvailable({ manage_inventory: true, inventory_quantity: 0 })).toBe(false)
  })

  it("نگاشت کامل یک واریانت (page_unique=variant.id، قیمت تومان، old_price، spec)", () => {
    const product: any = {
      id: "prod_123",
      title: "کانسیلر ام ان دی",
      handle: "mnd-concealer-301-5ml",
      subtitle: "زیرنویس تست",
      thumbnail: "https://api.aticomarket.com/static/thumb.webp",
      status: "published",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
      images: [
        { url: "https://api.aticomarket.com/static/1.webp", rank: 1 },
        { url: "https://api.aticomarket.com/static/2.webp", rank: 0 },
      ],
      categories: [{ name: "آرایشی", parent_category: { id: "pc1", name: "زیبایی" } }],
      metadata: { guarantee: "ضمانت ۱۸ ماه" },
      options: [{ title: "رنگ", values: [{ value: "مشکی" }] }],
    }
    const variant: any = {
      id: "variant_1",
      manage_inventory: true,
      allow_backorder: false,
      inventory_quantity: 3,
      options: [{ value: "مشکی" }],
      calculated_price: { calculated_amount: 6500000, original_amount: 7000000, currency_code: "irr" },
    }
    const { product: out } = mapVariantToTorobProduct(product, variant, CONFIG)
    expect(out.page_unique).toBe("variant_1")
    expect(out.product_group_id).toBe("prod_123")
    expect(out.current_price).toBe(650000)
    expect(out.old_price).toBe(700000)
    expect(out.availability).toBe(true)
    expect(out.image_links[0]).toContain("/static/2.webp")
    expect(out.page_url).toContain("v_id=variant_1")
    expect(out.spec).toEqual({ رنگ: "مشکی" })
    expect(out.guarantee).toBe("ضمانت ۱۸ ماه")
    expect(out.date_updated).toBe("2026-01-02T00:00:00.000Z")
  })

  it("بی‌قیمت → current_price=0 و availability=false؛ بدون old_price", () => {
    const product: any = { id: "prod_9", title: "Bedun", handle: "bedun", status: "published", created_at: "2026-01-01T00:00:00.000Z" }
    const variant: any = { id: "variant_9", manage_inventory: true, inventory_quantity: 5 }
    const { product: out, warnings } = mapVariantToTorobProduct(product, variant, CONFIG)
    expect(out.current_price).toBe(0)
    expect(out.availability).toBe(false)
    expect(out.old_price).toBeUndefined()
    expect(warnings.some((w) => w.type === "no_price")).toBe(true)
  })

  it("مرتب‌سازی date_added_desc با tie-break روی variant.id", () => {
    const rows: any[] = [
      {
        id: "prod_a",
        status: "published",
        created_at: "2026-01-01T00:00:00.000Z",
        variants: [{ id: "v_a1" }, { id: "v_a2" }],
      },
      {
        id: "prod_b",
        status: "published",
        created_at: "2026-02-01T00:00:00.000Z",
        variants: [{ id: "v_b1" }],
      },
    ]
    const entries = flattenFeedEntries(rows)
    sortFeedEntries(entries, "date_added_desc")
    const ids = entries.map((e) => e.variant.id)
    expect(ids[0]).toBe("v_b1")
    expect(ids).toEqual(["v_b1", "v_a2", "v_a1"])
  })
})

  describe("torob jwt (EdDSA, keypair موقت)", () => {
  const pair = makeKeyPair()
  const now = Date.now() / 1000

  it("توکن معتبر → ok", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now - 60 })
    const res = verifyTorobTokenWithKey(token, "api.aticomarket.com", {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res).toEqual({ ok: true })
  })

  it("توکن منقضی → reason=exp", () => {
    const token = buildJwt(pair, { exp: now - 100, nbf: now - 200 })
    const res = verifyTorobTokenWithKey(token, "api.aticomarket.com", {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("exp")
  })

  it("nbf آینده → reason=nbf", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now + 100 })
    const res = verifyTorobTokenWithKey(token, "api.aticomarket.com", {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("nbf")
  })

  it("aud غلط → reason=aud", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now - 60, aud: "other.com" })
    const res = verifyTorobTokenWithKey(token, "api.aticomarket.com", {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("aud")
  })

  it("alg غلط (HS256) → reason=alg", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now - 60 }, { alg: "HS256" })
    const res = verifyTorobTokenWithKey(token, "api.aticomarket.com", {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("alg")
  })

  it("امضای متفاوت → reason=sig", () => {
    const other = makeKeyPair()
    const token = buildJwt(other, { exp: now + 3600, nbf: now - 60 })
    const res = verifyTorobTokenWithKey(token, "api.aticomarket.com", {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("sig")
  })

  it("بدون هدر (token خالی) → reason=bad_token", () => {
    const res = verifyTorobTokenWithKey(undefined, "api.aticomarket.com", {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("bad_token")
  })

  it("aud آرایه‌ای: کاندیدا شامل aud توکن → ok / خارج از کاندیدا → aud", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now - 60 })
    const ok = verifyTorobTokenWithKey(token, ["other.com", "api.aticomarket.com"], {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(ok).toEqual({ ok: true })
    const bad = verifyTorobTokenWithKey(token, ["other.com"], {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.reason).toBe("aud")
  })

  it("server-side aud only: توکن با aud=shop-x.com → reason=aud (Host کلاینت در کاندیدا نیست)", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now - 60, aud: "shop-x.com" })
    // کاندیداهای سمت سرور شبیه route.ts: فقط TOROB_AUD + api_hostname
    const serverSideCandidates = [getTorobJwtAud(), CONFIG.api_hostname]
    const res = verifyTorobTokenWithKey(token, serverSideCandidates, {
      publicKey: pair.publicKey,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("aud")
  })

  it("کلید عمومی خراب → reason=bad_key و هرگز throw نمی‌کند", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now - 60 })
    const badPem = "-----BEGIN PUBLIC KEY-----\nnot-a-real-key\n-----END PUBLIC KEY-----"
    expect(() =>
      verifyTorobTokenWithKey(token, "api.aticomarket.com", {
        publicKey: badPem,
        nowSec: now,
      })
    ).not.toThrow()
    const res = verifyTorobTokenWithKey(token, "api.aticomarket.com", {
      publicKey: badPem,
      nowSec: now,
    })
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.reason).toBe("bad_key")
  })
})

// ─── TOROB-FULL مرحله ۱ — سه حالت off | log | enforce ─────────────────────────

describe("torob evaluateTorobRequest (سه حالت)", () => {
  const pair = makeKeyPair()
  const now = Date.now() / 1000
  const audCandidates = ["api.aticomarket.com"]

  const validToken = () => buildJwt(pair, { exp: now + 3600, nbf: now - 60 })
  const expiredToken = () => buildJwt(pair, { exp: now - 100, nbf: now - 200 })

  const evaluate = (
    mode: "off" | "log" | "enforce",
    token: unknown,
    tokenVersion: unknown = "1"
  ) =>
    evaluateTorobRequest({
      mode,
      token,
      tokenVersion,
      audCandidates,
      publicKey: pair.publicKey,
      nowSec: now,
    })

  it("off → بدون اعتبارسنجی، allowed=true، status=off (حتی بدون هدر)", () => {
    expect(evaluate("off", undefined)).toEqual({ mode: "off", status: "off", allowed: true })
    expect(evaluate("off", "garbage.token.here")).toEqual({
      mode: "off",
      status: "off",
      allowed: true,
    })
  })

  it("log + توکن معتبر → allowed=true, status=valid", () => {
    expect(evaluate("log", validToken())).toEqual({ mode: "log", status: "valid", allowed: true })
  })

  it("log + توکن منقضی → رد نمی‌شود، فقط status=exp", () => {
    const res = evaluate("log", expiredToken())
    expect(res.allowed).toBe(true)
    expect(res.status).toBe("exp")
  })

  it("log + بدون هدر → رد نمی‌شود، status=missing_token", () => {
    const res = evaluate("log", undefined)
    expect(res.allowed).toBe(true)
    expect(res.status).toBe("missing_token")
  })

  it("log + aud اشتباه → رد نمی‌شود، status=aud", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now - 60, aud: "evil.com" })
    const res = evaluate("log", token)
    expect(res.allowed).toBe(true)
    expect(res.status).toBe("aud")
  })

  it("enforce + توکن معتبر → allowed=true", () => {
    expect(evaluate("enforce", validToken())).toEqual({
      mode: "enforce",
      status: "valid",
      allowed: true,
    })
  })

  it("enforce + توکن منقضی → allowed=false (مسیر 401)", () => {
    const res = evaluate("enforce", expiredToken())
    expect(res.allowed).toBe(false)
    expect(res.status).toBe("exp")
  })

  it("enforce + بدون هدر → allowed=false", () => {
    const res = evaluate("enforce", undefined)
    expect(res.allowed).toBe(false)
    expect(res.status).toBe("missing_token")
  })

  it("enforce + امضای اشتباه → allowed=false, status=sig", () => {
    const other = makeKeyPair()
    const token = buildJwt(other, { exp: now + 3600, nbf: now - 60 })
    const res = evaluate("enforce", token)
    expect(res.allowed).toBe(false)
    expect(res.status).toBe("sig")
  })

  it("enforce + nbf آینده → allowed=false, status=nbf", () => {
    const token = buildJwt(pair, { exp: now + 3600, nbf: now + 100 })
    const res = evaluate("enforce", token)
    expect(res.allowed).toBe(false)
    expect(res.status).toBe("nbf")
  })

  it("enforce + نسخهٔ هدر نامعتبر → allowed=false, status=bad_token_version", () => {
    const res = evaluate("enforce", validToken(), "2")
    expect(res.allowed).toBe(false)
    expect(res.status).toBe("bad_token_version")
  })
})

// ─── TOROB-FULL مرحله ۱ — خواندن env در config ────────────────────────────────

describe("torob config env (TOROB_JWT_MODE / TOROB_AUD / TOROB_PUBLIC_KEY)", () => {
  const saved: Record<string, string | undefined> = {}
  const KEYS = ["TOROB_JWT_MODE", "TOROB_AUD", "TOROB_PUBLIC_KEY"]

  beforeEach(() => {
    for (const k of KEYS) saved[k] = process.env[k]
    for (const k of KEYS) delete process.env[k]
  })

  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
  })

  it("پیش‌فرض‌ها: mode=log و aud=api.aticomarket.com و کلید fallback", () => {
    expect(getTorobJwtMode()).toBe("log")
    expect(getTorobJwtAud()).toBe("api.aticomarket.com")
    expect(getTorobJwtPublicKey()).toBe(TOROB_PUBLIC_KEY_PEM)
  })

  it("TOROB_JWT_MODE فقط off/enforce؛ هر مقدار دیگری → log", () => {
    process.env.TOROB_JWT_MODE = "off"
    expect(getTorobJwtMode()).toBe("off")
    process.env.TOROB_JWT_MODE = "enforce"
    expect(getTorobJwtMode()).toBe("enforce")
    process.env.TOROB_JWT_MODE = "ENFORCE"
    expect(getTorobJwtMode()).toBe("enforce")
    process.env.TOROB_JWT_MODE = "bogus"
    expect(getTorobJwtMode()).toBe("log")
    process.env.TOROB_JWT_MODE = ""
    expect(getTorobJwtMode()).toBe("log")
  })

  it("TOROB_AUD مقدار دلخواه (با trim)", () => {
    process.env.TOROB_AUD = " feed.example.com "
    expect(getTorobJwtAud()).toBe("feed.example.com")
  })

  it("TOROB_PUBLIC_KEY: PEM کامل همان است؛ base64 خام در PEM بسته‌بندی و قابل createPublicKey", () => {
    process.env.TOROB_PUBLIC_KEY = TOROB_PUBLIC_KEY_PEM
    expect(getTorobJwtPublicKey()).toBe(TOROB_PUBLIC_KEY_PEM)

    const bare = TOROB_PUBLIC_KEY_PEM.replace(/-----[^-]+-----\s*/g, "").replace(/\s+/g, "")
    process.env.TOROB_PUBLIC_KEY = bare
    const out = getTorobJwtPublicKey()
    expect(out).toContain("-----BEGIN PUBLIC KEY-----")
    expect(out).toContain(bare)
    expect(out).toContain("-----END PUBLIC KEY-----")
    expect(() => createPublicKey(out)).not.toThrow()
  })

  it("TOROB_PUBLIC_KEY با \\n لیترال → PEM معتبر بدون خطا", () => {
    const withLiteralNewlines = TOROB_PUBLIC_KEY_PEM.replace(/\n/g, "\\n")
    expect(withLiteralNewlines).not.toBe(TOROB_PUBLIC_KEY_PEM)
    process.env.TOROB_PUBLIC_KEY = withLiteralNewlines
    const out = getTorobJwtPublicKey()
    expect(out).toBe(TOROB_PUBLIC_KEY_PEM)
    expect(() => createPublicKey(out)).not.toThrow()
  })
})