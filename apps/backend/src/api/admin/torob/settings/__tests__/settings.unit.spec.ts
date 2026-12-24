/**
 * G64-TOROB-ADMIN — unit spec برای admin/torob/settings (بدون DB).
 *
 * مسیرهای تست‌شده:
 *  ۱) GET → کانفیگ normalize شده برمی‌گردد.
 *  ۲) PUT معتبر → patch در config ذخیره و کانفیگ جدید برمی‌گردد.
 *  ۳) PUT معتبر → کش فید ترب ابطال می‌شود (bumpTorobFeedVersion).
 *  ۴) PUT نامعتبر (price_unit خراب) → 400 و بدون ابطال کش.
 *  ۵) PUT نامعتبر (api_hostname خالی) → 400 و بدون ابطال کش.
 */
import { getTorobCacheVersion } from "../../../../../lib/torob/cache"

// ─── mock کردن سرویس ماژول‌ها ─────────────────────────────────────────────────
const mockGetModuleConfig = jest.fn()
const mockMergeModuleConfig = jest.fn()

jest.mock("../../../../../modules/modules", () => ({
  MODULES_MODULE: "MODULES_MODULE",
  default: class FakeModulesService {
    getModuleConfig = mockGetModuleConfig
    mergeModuleConfig = mockMergeModuleConfig
  },
}))

import { GET, PUT } from "../route"

// ─── ابزارهای تست ─────────────────────────────────────────────────────────────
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

function fakeRequest(body: any = {}) {
  return {
    body,
    scope: {
      resolve: (key: string) => {
        if (key === "MODULES_MODULE")
          return new (require("../../../../../modules/modules").default)()
        return undefined
      },
    },
  } as any
}

const SAVED_CONFIG = {
  price_unit: "rial",
  api_hostname: "api.aticomarket.com",
  storefront_url: "https://aticomarket.com",
  product_path_prefix: "/ir/products/",
  seller_name: null,
  seller_city: null,
}

describe("admin/torob/settings — GET", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetModuleConfig.mockReset()
    mockGetModuleConfig.mockResolvedValue({ ...SAVED_CONFIG })
  })

  it("کانفیگ normalize شده برمی‌گرداند", async () => {
    const res = fakeResponse()
    await GET(fakeRequest() as any, res as any)

    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ config: expect.objectContaining(SAVED_CONFIG) })
    expect(mockGetModuleConfig).toHaveBeenCalledWith("torob")
  })
})

describe("admin/torob/settings — PUT", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetModuleConfig.mockReset()
    mockMergeModuleConfig.mockReset()
    mockGetModuleConfig.mockResolvedValue({ ...SAVED_CONFIG })
    mockMergeModuleConfig.mockResolvedValue({ ...SAVED_CONFIG })
  })

  it("patch معتبر را ذخیره و کانفیگ جدید برمی‌گرداند", async () => {
    const updated = { ...SAVED_CONFIG, price_unit: "toman" as const, seller_name: "آتیکو" }
    mockMergeModuleConfig.mockResolvedValue(updated)
    mockGetModuleConfig.mockResolvedValue(updated)

    const res = fakeResponse()
    await PUT(fakeRequest({ price_unit: "toman", seller_name: "آتیکو" }) as any, res as any)

    expect(res.statusCode).toBe(200)
    expect(mockMergeModuleConfig).toHaveBeenCalledWith("torob", {
      price_unit: "toman",
      seller_name: "آتیکو",
    })
    expect(res.body.config.price_unit).toBe("toman")
    expect(res.body.config.seller_name).toBe("آتیکو")
  })

  it("کش فید ترب را ابطال می‌کند (bump نسخه)", async () => {
    const before = getTorobCacheVersion()

    const res = fakeResponse()
    await PUT(fakeRequest({ seller_city: "تهران" }) as any, res as any)

    expect(res.statusCode).toBe(200)
    expect(getTorobCacheVersion()).toBe(before + 1)
  })

  it("price_unit نامعتبر → 400 بدون ابطال کش", async () => {
    const before = getTorobCacheVersion()

    const res = fakeResponse()
    await PUT(fakeRequest({ price_unit: "dollar" }) as any, res as any)

    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/price_unit/)
    expect(getTorobCacheVersion()).toBe(before)
    expect(mockMergeModuleConfig).not.toHaveBeenCalled()
  })

  it("api_hostname خالی → 400 بدون ابطال کش", async () => {
    const before = getTorobCacheVersion()

    const res = fakeResponse()
    await PUT(fakeRequest({ api_hostname: "   " }) as any, res as any)

    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/api_hostname/)
    expect(getTorobCacheVersion()).toBe(before)
    expect(mockMergeModuleConfig).not.toHaveBeenCalled()
  })

  it("storefront_url غیررشته‌ای → 400", async () => {
    const res = fakeResponse()
    await PUT(fakeRequest({ storefront_url: 123 }) as any, res as any)

    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/storefront_url/)
  })

  it("خطای سرویس → 500", async () => {
    mockMergeModuleConfig.mockRejectedValue(new Error("db down"))

    const res = fakeResponse()
    await PUT(fakeRequest({ seller_city: "تهران" }) as any, res as any)

    expect(res.statusCode).toBe(500)
    expect(res.body.error).toBe("db down")
  })
})
