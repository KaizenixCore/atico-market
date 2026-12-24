import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { MODULES_MODULE } from "../../../../modules/modules"
import {
  TOROB_MODULE_KEY,
  normalizeTorobConfig,
  getTorobJwtAud,
  getTorobJwtMode,
} from "../../../../lib/torob/config"
import { evaluateTorobRequest } from "../../../../lib/torob/jwt"
import {
  buildTorobFeed,
  parsePageUrl,
  parseTorobRequestBody,
  type BuildFeedResult,
} from "../../../../lib/torob/feed"
import {
  buildTorobCacheKey,
  getTorobCache,
  setTorobCache,
} from "../../../../lib/torob/cache"

/**
 * POST /torob_api/v3/products — Product API v3 ترب.
 *
 * مستندات: https://github.com/torob/Torob-Sync/blob/main/product_api_v3.md
 *  - احراز: JWT در X-Torob-Token (EdDSA/ed25519) + X-Torob-Token-Version: 1
 *  - aud: فقط با مقادیر سمت سرور (TOROB_AUD + api_hostname) مقایسه می‌شود؛
 *    Host/X-Forwarded-Host کلاینت قابل جعل هستند و هرگز در کاندیدا نیستند (فقط لاگ دیباگ)
 *  - حالت: TOROB_JWT_MODE = off | log (پیش‌فرض، فقط لاگ) | enforce (401)
 *  - خطاها: ماژول غیرفعال 403 | توکن نامعتبر (فقط enforce) 401 | بدنهٔ نامعتبر 400 {"error":"..."}
 *  - کش: فقط بعد از بررسی ماژول + JWT، بر اساس پارامترها + تنظیمات مؤثر (TTL از env)؛
 *    هر تغییر قیمت/موجودی/محصول کل کش را ابطال می‌کند.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const startedAt = Date.now()
  const service = req.scope.resolve(MODULES_MODULE)

  const active = await service.isModuleActive(TOROB_MODULE_KEY)
  if (!active) {
    return res.status(403).json({ error: "torob module is not active" })
  }

  const config = normalizeTorobConfig(await service.getModuleConfig(TOROB_MODULE_KEY))

  // aud مجاز سمت سرور: فقط TOROB_AUD (پیش‌فرض api.aticomarket.com) + api_hostname.
  // Host / X-Forwarded-Host هرگز در کاندیدا قرار نمی‌گیرند (قابل جعل توسط کلاینت هستند).
  const audCandidates = Array.from(
    new Set(
      [getTorobJwtAud(), config.api_hostname].filter((v): v is string => Boolean(v))
    )
  )

  const mode = getTorobJwtMode()
  const jwtEval = evaluateTorobRequest({
    mode,
    token: req.headers["x-torob-token"],
    tokenVersion: req.headers["x-torob-token-version"],
    audCandidates,
  })

  if (jwtEval.status !== "valid" && jwtEval.status !== "off") {
    // فقط برای دیباگِ وضعیت نامعتبر، Host/X-Forwarded-Host لاگ می‌شوند؛ هرگز در مقایسه aud استفاده نمی‌شوند
    const host = typeof req.headers.host === "string" ? req.headers.host : ""
    const xfhRaw = req.headers["x-forwarded-host"]
    const xfhFirst = (Array.isArray(xfhRaw) ? xfhRaw[0] : xfhRaw) || ""
    const xfh = xfhFirst.split(",")[0].trim()
    console.warn(`[torob] jwt status=${jwtEval.status} host=${host} xfh=${xfh}`)

    // ثبت در پیکربندی ماژول فقط وقتی درخواست واقعاً رد می‌شود (enforce)؛ در log فقط لاگ می‌گیریم
    if (!jwtEval.allowed) {
      await service
        .mergeModuleConfig(TOROB_MODULE_KEY, {
          last_request_at: new Date().toISOString(),
          last_error: `jwt:${jwtEval.status}`,
        })
        .catch(() => {})
      return res.status(401).json({ error: "unauthorized" })
    }
  }

  const parsed = parseTorobRequestBody(req.body)
  if (parsed.error) {
    await service
      .mergeModuleConfig(TOROB_MODULE_KEY, {
        last_request_at: new Date().toISOString(),
        last_error: `body:${parsed.error}`,
      })
      .catch(() => {})
    return res.status(400).json({ error: parsed.error })
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  // کلید کش فقط از پارامترهای درخواست + تنظیمات مؤثر فید ساخته می‌شود.
  const cacheKey = buildTorobCacheKey(
    { mode: parsed.mode, sort: (parsed.data as any)?.sort ?? null, data: parsed.data },
    config
  )

  // کش فقط بعد از بررسی فعال‌بودن ماژول + اعتبارسنجی JWT تحویل داده می‌شود.
  const cached = getTorobCache(cacheKey)
  if (cached) {
    const cachedRes = {
      api_version: "torob_api_v3",
      current_page: cached.current_page,
      total: cached.total,
      max_pages: cached.max_pages,
      next_cursor: cached.next_cursor,
      products: cached.pages,
    }
    console.info(
      `[torob] hit status=${jwtEval.status} from_cache=1 total=${cached.total} ms=${Date.now() - startedAt}`
    )
    return res.json(cachedRes)
  }

  try {
    let feed: BuildFeedResult

    if (parsed.mode === "page_urls") {
      const urls = (parsed.data as { page_urls: string[] }).page_urls
      for (const u of urls) {
        if (!parsePageUrl(u)) {
          await service
            .mergeModuleConfig(TOROB_MODULE_KEY, {
              last_request_at: new Date().toISOString(),
              last_error: "body:invalid page_url",
            })
            .catch(() => {})
          return res.status(400).json({ error: "invalid page_url" })
        }
      }
      feed = await buildTorobFeed(query, { config, mode: "page_urls", pageUrls: urls })
    } else if (parsed.mode === "page_uniques") {
      const uniques = (parsed.data as { page_uniques: string[] }).page_uniques
      feed = await buildTorobFeed(query, { config, mode: "page_uniques", pageUniques: uniques })
    } else if (parsed.mode === "cursor") {
      const cursor = (parsed.data as { cursor: string }).cursor
      feed = await buildTorobFeed(query, { config, mode: "cursor", cursor, sort: "product_id_desc" })
    } else if (parsed.mode === "page") {
      const { page, sort } = parsed.data as { page: number; sort: "date_added_desc" | "date_updated_desc" | "product_id_desc" }
      feed = await buildTorobFeed(query, { config, mode: "page", page, sort })
    } else {
      return res.status(400).json({ error: "invalid request body" })
    }

    await service
      .mergeModuleConfig(TOROB_MODULE_KEY, {
        last_request_at: new Date().toISOString(),
        last_error:
          jwtEval.status === "valid" || jwtEval.status === "off"
            ? null
            : `jwt:${jwtEval.status}`,
      })
      .catch(() => {})

    // ذخیره در کش (TTL از env) — بعد از ساخت موفق فید.
    setTorobCache(cacheKey, feed)

    console.info(
      `[torob] hit status=${jwtEval.status} from_cache=0 total=${feed.total} ms=${Date.now() - startedAt}`
    )

    return res.json({
      api_version: "torob_api_v3",
      current_page: feed.current_page,
      total: feed.total,
      max_pages: feed.max_pages,
      next_cursor: feed.next_cursor,
      products: feed.pages,
    })
  } catch (err: any) {
    console.error("[torob] feed error:", err?.message || err)
    await service
      .mergeModuleConfig(TOROB_MODULE_KEY, {
        last_request_at: new Date().toISOString(),
        last_error: "feed_error",
      })
      .catch(() => {})
    return res.status(500).json({ error: "internal server error" })
  }
}