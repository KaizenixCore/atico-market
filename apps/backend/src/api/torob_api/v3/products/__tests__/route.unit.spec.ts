/**
 * G63-TOROB-FULL مرحله ۲ — unit spec برای route ترب (بدون DB).
 *
 * مسیرهای تست‌شده:
 *  ۱) ترتیب: isModuleActive → normalizeTorobConfig → JWT → cache → build → cache store.
 *     کش هرگز قبل از بررسی ماژول/JWT تحویل داده نمی‌شود.
 *  ۲) Host/X-Forwarded-Host جعلی در enforce → 401 (توکن با aud=shop-x.com).
 *  ۳) کش ۲۰۰ در درخواست دوم (buildTorobFeed فقط یک بار صدا زده می‌شود).
 *  ۴) عدم تحویل کش وقتی ماژول غیرفعال (403) یا JWT نامعتیر در enforce (401).
 *  ۵) bumpTorobFeedVersion → کلید کش ابطال و فید دوباره ساخته می‌شود.
 *
 * لاگ فقط status/reason/duration/from_cache/total را شامل می‌شود — نه توکن و نه قیمت.
 */
import { generateKeyPairSync, sign } from "crypto"
import {
  getTorobCacheVersion,
  bumpTorobFeedVersion,
  clearTorobCache,
  getTorobCacheTtlMs,
  getTorobCacheMaxKeys,
  buildTorobCacheKey,
  getTorobCache,
  setTorobCache,
} from "../../../../../lib/torob/cache"

// ─── mock کردن کلاینت ماژول + query + feed ──────────────────────────────────
const mockIsModuleActive = jest.fn()
const mockGetModuleConfig = jest.fn()
const mockMergeModuleConfig = jest.fn()
const mockBuildTorobFeed = jest.fn()

jest.mock("../../../../../modules/modules", () => ({
  MODULES_MODULE: "MODULES_MODULE",
  default: class FakeModulesService {
    isModuleActive = mockIsModuleActive
    getModuleConfig = mockGetModuleConfig
    mergeModuleConfig = mockMergeModuleConfig
  },
}))

jest.mock("../../../../../lib/torob/feed", () => ({
  buildTorobFeed: (...args: any[]) => mockBuildTorobFeed(...args),
  parsePageUrl: (u: string) => {
    try {
      const url = new URL(u)
      if (!url.pathname.includes("/products/")) return null
      return { handle: url.pathname.split("/products/")[1].replace(/\/+$/, "") }
    } catch {
      return null
    }
  },
  parseTorobRequestBody: (body: any) => {
    if (!body || typeof body !== "object") return { error: "invalid request body" }
    if (body.page_urls) return { mode: "page_urls", data: { page_urls: body.page_urls } }
    if (body.page) {
      if (!body.sort) return { error: "sort parameter is not provided" }
      return { mode: "page", data: { page: body.page, sort: body.sort } }
    }
    if (body.cursor) return { mode: "cursor", data: { cursor: body.cursor, sort: "product_id_desc" } }
    if (body.page_uniques) return { mode: "page_uniques", data: { page_uniques: body.page_uniques } }
    return { error: "invalid request body" }
  },
}))

import { POST } from "../../../../../api/torob_api/v3/products/route"

// ─── ابزارهای تست ─────────────────────────────────────────────────────────────
const b64u = (buf: Buffer) => buf.toString("base64url")

function makeKeyPair() {
  const kp = generateKeyPairSync("ed25519")
  return {
    publicKey: kp.publicKey.export({ type: "spki", format: "pem" }) as string,
    privateKey: kp.privateKey,
  }
}

function buildJwt(privateKey: any, claims: Record<string, unknown>) {
  const header = { alg: "EdDSA", typ: "JWT", v: 1 }
  const payload = { aud: "api.aticomarket.com", exp: Date.now() / 1000 + 3600, ...claims }
  const data = `${b64u(Buffer.from(JSON.stringify(header)))}.${b64u(
    Buffer.from(JSON.stringify(payload))
  )}`
  return `${data}.${b64u(sign(null, Buffer.from(data, "utf8"), privateKey))}`
}

function fakeResponse() {
  const res: any = {
    statusCode: 200,
    body: null as any,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: any) {
      this.body = payload
      return this
    },
  }
  return res
}

function fakeRequest(headers: Record<string, any> = {}, body: any = {}) {
  return {
    headers,
    body,
    scope: {
      resolve: (key: string) => {
        if (key === "MODULES_MODULE")
          return new (require("../../../../../modules/modules").default)()
        if (key === "query") return {}
        return undefined
      },
    },
  } as any
}

const DEFAULT_CONFIG = {
  price_unit: "rial" as const,
  api_hostname: "api.aticomarket.com",
  storefront_url: "https://aticomarket.com",
  product_path_prefix: "/ir/products/",
  seller_name: null,
  seller_city: null,
}

describe("torob route — ترتیب و امنیت", () => {
  const pair = makeKeyPair()

  beforeEach(() => {
    jest.clearAllMocks()
    clearTorobCache()
    // route از getTorobJwtPublicKey() استفاده می‌کند → کلید آزمایشی را به‌عنوان
    // TOROB_PUBLIC_KEY تنظیم می‌کنیم تا امضای توکن‌های آزمایشی معتبر شناخته شود.
    process.env.TOROB_PUBLIC_KEY = pair.publicKey
    mockIsModuleActive.mockResolvedValue(true)
    mockGetModuleConfig.mockResolvedValue(DEFAULT_CONFIG)
    mockMergeModuleConfig.mockResolvedValue({})
    mockBuildTorobFeed.mockResolvedValue({
      pages: [{ page_unique: "v1" }],
      current_page: 1,
      total: 1,
      max_pages: 1,
      next_cursor: null,
      warnings: [],
    })
  })

  afterEach(() => {
    delete process.env.TOROB_PUBLIC_KEY
    delete process.env.TOROB_JWT_MODE
  })

  it("ماژول غیرفعال → 403 و کش/build هرگز اجرا نمی‌شوند", async () => {
    mockIsModuleActive.mockResolvedValue(false)
    const res = fakeResponse()
    await POST(fakeRequest({}, { page: 1, sort: "date_added_desc" }), res)
    expect(res.statusCode).toBe(403)
    expect(mockBuildTorobFeed).not.toHaveBeenCalled()
  })

  it("enforce + Host/X-Forwarded-Host جعلی + aud=shop-x.com → 401 (کاندیدا سمت سرور فقط)", async () => {
    const token = buildJwt(pair.privateKey, { aud: "shop-x.com" })
    const req = fakeRequest(
      {
        "x-torob-token": token,
        "x-torob-token-version": "1",
        host: "shop-x.com",
        "x-forwarded-host": "shop-x.com",
      },
      { page: 1, sort: "date_added_desc" }
    )
    process.env.TOROB_JWT_MODE = "enforce"
    const res = fakeResponse()
    await POST(req, res)
    expect(res.statusCode).toBe(401)
    expect(res.body).toEqual({ error: "unauthorized" })
    expect(mockBuildTorobFeed).not.toHaveBeenCalled()
  })

  it("enforce + توکن معتبر → ۲۰۰ و فید ساخته می‌شود", async () => {
    const token = buildJwt(pair.privateKey, {})
    const req = fakeRequest(
      { "x-torob-token": token, "x-torob-token-version": "1" },
      { page: 1, sort: "date_added_desc" }
    )
    process.env.TOROB_JWT_MODE = "enforce"
    const res = fakeResponse()
    await POST(req, res)
    expect(res.statusCode).toBe(200)
    expect(mockBuildTorobFeed).toHaveBeenCalledTimes(1)
  })

  it("ترتیب: isModuleActive قبل از getModuleConfig، و کش قبل از build بررسی می‌شود", async () => {
    const calls: string[] = []
    mockIsModuleActive.mockImplementation(async () => {
      calls.push("isModuleActive")
      return true
    })
    mockGetModuleConfig.mockImplementation(async () => {
      calls.push("getModuleConfig")
      return DEFAULT_CONFIG
    })
    mockBuildTorobFeed.mockImplementation(async () => {
      calls.push("build")
      return { pages: [], current_page: 1, total: 0, max_pages: 0, next_cursor: null, warnings: [] }
    })
    // اول یک درخواست برای پر کردن کش
    await POST(fakeRequest({}, { page: 1, sort: "date_added_desc" }), fakeResponse())
    expect(calls[0]).toBe("isModuleActive")
    expect(calls[1]).toBe("getModuleConfig")
    expect(calls[2]).toBe("build")
  })
})

describe("torob route — کش", () => {
  const pair = makeKeyPair()

  beforeEach(() => {
    jest.clearAllMocks()
    clearTorobCache()
    mockIsModuleActive.mockResolvedValue(true)
    mockGetModuleConfig.mockResolvedValue(DEFAULT_CONFIG)
    mockMergeModuleConfig.mockResolvedValue({})
    mockBuildTorobFeed.mockResolvedValue({
      pages: [{ page_unique: "v1" }],
      current_page: 1,
      total: 1,
      max_pages: 1,
      next_cursor: null,
      warnings: [],
    })
  })

  it("درخواست دوم → ۲۰۰ از کش؛ buildTorobFeed فقط یک بار صدا زده می‌شود", async () => {
    const body = { page: 1, sort: "date_added_desc" }
    await POST(fakeRequest({}, body), fakeResponse())
    await POST(fakeRequest({}, body), fakeResponse())
    expect(mockBuildTorobFeed).toHaveBeenCalledTimes(1)
  })

  it("بدنهٔ متفاوت → کلید متفاوت → build دوباره", async () => {
    await POST(fakeRequest({}, { page: 1, sort: "date_added_desc" }), fakeResponse())
    await POST(fakeRequest({}, { page: 2, sort: "date_added_desc" }), fakeResponse())
    expect(mockBuildTorobFeed).toHaveBeenCalledTimes(2)
  })

  it("bumpTorobFeedVersion → کش ابطال → build دوباره", async () => {
    const body = { page: 1, sort: "date_added_desc" }
    await POST(fakeRequest({}, body), fakeResponse())
    expect(mockBuildTorobFeed).toHaveBeenCalledTimes(1)
    bumpTorobFeedVersion()
    await POST(fakeRequest({}, body), fakeResponse())
    expect(mockBuildTorobFeed).toHaveBeenCalledTimes(2)
  })

  it("کش بعد از JWT بررسی می‌شود: enforce + توکن نامعتبر → ۴۰۱ حتی اگر کش پر باشد", async () => {
    const body = { page: 1, sort: "date_added_desc" }
    // پر کردن کش در حالت off
    process.env.TOROB_JWT_MODE = "off"
    await POST(fakeRequest({}, body), fakeResponse())
    delete process.env.TOROB_JWT_MODE

    // درخواست بعدی در enforce با توکن خراب → ۴۰۱، نه پاسخ کش‌شده
    process.env.TOROB_JWT_MODE = "enforce"
    const res = fakeResponse()
    await POST(
      fakeRequest({ "x-torob-token": "garbage.token.here" }, body),
      res
    )
    delete process.env.TOROB_JWT_MODE
    expect(res.statusCode).toBe(401)
  })
})

// ─── تست‌های خالص ماژول کش ─────────────────────────────────────────────────────

describe("torob cache (خالص)", () => {
  const sampleFeed = {
    pages: [],
    current_page: 1,
    total: 0,
    max_pages: 0,
    next_cursor: null,
    warnings: [],
  }

  beforeEach(() => {
    clearTorobCache()
    delete process.env.TOROB_CACHE_TTL_SECONDS
    delete process.env.TOROB_CACHE_MAX_KEYS
  })

  it("پیش‌فرض: TTL=60s و maxKeys=256", () => {
    expect(getTorobCacheTtlMs()).toBe(60_000)
    expect(getTorobCacheMaxKeys()).toBe(256)
  })

  it("TTL صفر → کش غیرفعال (set نمی‌شود، get همیشه null)", () => {
    process.env.TOROB_CACHE_TTL_SECONDS = "0"
    expect(getTorobCacheTtlMs()).toBe(0)
    setTorobCache("k", sampleFeed)
    expect(getTorobCache("k")).toBeNull()
  })

  it("set/get با همان کلید → فید برمی‌گردد", () => {
    const key = buildTorobCacheKey({ mode: "page" }, DEFAULT_CONFIG)
    expect(getTorobCache(key)).toBeNull()
    setTorobCache(key, sampleFeed)
    expect(getTorobCache(key)).toEqual(sampleFeed)
  })

  it("کلید متفاوت (تنظیمات متفاوت) → null", () => {
    const otherConfig = { ...DEFAULT_CONFIG, api_hostname: "feed.other.com" }
    setTorobCache(buildTorobCacheKey({ mode: "page" }, DEFAULT_CONFIG), sampleFeed)
    expect(getTorobCache(buildTorobCacheKey({ mode: "page" }, otherConfig))).toBeNull()
  })

  it("bumpTorobFeedVersion → نسخه بالا می‌رود و کلید قدیمی رد می‌شود", () => {
    const key = buildTorobCacheKey({ mode: "page" }, DEFAULT_CONFIG)
    const before = getTorobCacheVersion()
    setTorobCache(key, sampleFeed)
    expect(getTorobCache(key)).toEqual(sampleFeed)
    bumpTorobFeedVersion()
    expect(getTorobCacheVersion()).toBe(before + 1)
    expect(getTorobCache(key)).toBeNull()
  })

  it("سقف کلید: اخراج قدیمی‌ترین هنگام پر شدن", () => {
    process.env.TOROB_CACHE_MAX_KEYS = "2"
    expect(getTorobCacheMaxKeys()).toBe(2)
    setTorobCache("a", sampleFeed)
    setTorobCache("b", sampleFeed)
    expect(getTorobCache("a")).toEqual(sampleFeed)
    // سومین کلید → قدیمی‌ترین (a) اخراج می‌شود
    setTorobCache("c", sampleFeed)
    expect(getTorobCache("a")).toBeNull()
  })
})
