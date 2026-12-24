/**
 * G63-TOROB-1 — توکن JWT ترب (Product API v3).
 *
 * مستندات: https://github.com/torob/Torob-Sync/blob/main/torob_api_token_guide.md
 *  - الگوریتم: EdDSA (ed25519)
 *  - هدرها: X-Torob-Token (JWT) + X-Torob-Token-Version: 1
 *  - ادعاها: aud (=هاست endpoint) ، exp ، nbf
 *  - تایید امضا با کلید عمومی رسمی ترب — بدون وابستگی جدید (node:crypto)
 *
 * امنیت: این ماژول هرگز توکن را در لاگ چاپ نمی‌کند؛ فقط علت رد (بدون مقدار).
 */
import { createPublicKey, verify as cryptoVerify, type KeyObject } from "crypto"
import {
  TOROB_PUBLIC_KEY_PEM,
  getTorobJwtPublicKey,
  type TorobJwtMode,
} from "./config"

// backward-compat: ثابت کلید از config خوانده می‌شود؛ اینجا فقط re-export می‌شود
export { TOROB_PUBLIC_KEY_PEM }

/** حداکثر انحراف مجاز ساعت (ثانیه) بین سرور و صادرکنندهٔ توکن. */
export const TOROB_CLOCK_SKEW_SECONDS = 30

export type TorobJwtRejectReason =
  | "bad_token" // ساختار / base64url / JSON نامعتبر
  | "bad_key" // کلید عمومی پیکربندی‌شده نامعتبر (createPublicKey ناموفق)
  | "sig" // امضا با کلید عمومی ترب نمی‌خواند
  | "exp" // توکن منقضی شده
  | "nbf" // قبل از زمان اعتبار
  | "aud" // aud با هاست سرور نمی‌خواند
  | "alg" // الگوریتم هدر EdDSA نیست

export type TorobJwtResult = { ok: true } | { ok: false; reason: TorobJwtRejectReason }

let cachedKey: { pem: string; key: KeyObject } | null = null

/**
 * کلید عمومی را از PEM می‌سازد و کش می‌کند.
 * هرگز throw نمی‌کند؛ در صورت PEM نامعتبر null برمی‌گرداند (reject reason=bad_key).
 */
function publicKey(pem: string): KeyObject | null {
  if (cachedKey && cachedKey.pem === pem) return cachedKey.key
  try {
    cachedKey = { pem, key: createPublicKey(pem) }
    return cachedKey.key
  } catch {
    return null
  }
}

function b64uToBuffer(part: string): Buffer | null {
  try {
    if (!part) return null
    const buf = Buffer.from(part, "base64url")
    return buf.length ? buf : null
  } catch {
    return null
  }
}

function reject(reason: TorobJwtRejectReason): TorobJwtResult {
  console.warn(`[torob] jwt reject reason=${reason}`)
  return { ok: false, reason }
}

/**
 * تایید توکن ترب با یک کلید عمومی دلخواه (برای تست‌ها).
 * `publicKey` یک PEM/SPKI کامل است؛ پیچش DER دستی انجام نمی‌شود.
 */
export function verifyTorobTokenWithKey(
  token: unknown,
  expectedAud: string | string[],
  opts: { publicKey?: string; nowSec?: number } = {}
): TorobJwtResult {
  const nowSec = opts.nowSec ?? Date.now() / 1000
  const pem = opts.publicKey || TOROB_PUBLIC_KEY_PEM

  if (typeof token !== "string" || !token) return reject("bad_token")

  const parts = token.split(".")
  if (parts.length !== 3) return reject("bad_token")

  const [h, p, s] = parts
  let header: Record<string, unknown>
  let payload: Record<string, unknown>
  try {
    header = JSON.parse(b64uToBuffer(h)?.toString("utf8") || "")
    payload = JSON.parse(b64uToBuffer(p)?.toString("utf8") || "")
  } catch {
    return reject("bad_token")
  }
  if (!header || typeof header !== "object" || !payload || typeof payload !== "object") {
    return reject("bad_token")
  }

  // هدر باید دقیقاً EdDSA باشد — وگرنه 401
  if (header.alg !== "EdDSA") return reject("alg")
  const tokenVersion = (header as Record<string, unknown>).v
  if (tokenVersion !== undefined && tokenVersion !== 1 && tokenVersion !== "1") {
    return reject("alg")
  }

  // exp / nbf با تلورانس ۳۰ ثانیه
  const exp = typeof payload.exp === "number" ? payload.exp : Number(payload.exp)
  const nbf = typeof payload.nbf === "number" ? payload.nbf : Number(payload.nbf)
  if (Number.isFinite(exp) && nowSec > exp + TOROB_CLOCK_SKEW_SECONDS) return reject("exp")
  if (Number.isFinite(nbf) && nowSec < nbf - TOROB_CLOCK_SKEW_SECONDS) return reject("nbf")

  const allowedAud = Array.isArray(expectedAud) ? expectedAud : [expectedAud]
  if (typeof payload.aud !== "string" || !allowedAud.includes(payload.aud)) return reject("aud")

  const sig = b64uToBuffer(s)
  if (!sig) return reject("bad_token")

  // ساخت کلید ممکن است throw کند (PEM نامعتبر) → هرگز throw، بلکه reject("bad_key")
  const key = publicKey(pem)
  if (!key) return reject("bad_key")

  try {
    const data = Buffer.from(`${h}.${p}`, "utf8")
    const ok = cryptoVerify(null, data, key, sig)
    return ok ? { ok: true } : reject("sig")
  } catch {
    return reject("bad_token")
  }
}

/** تایید توکن ترب با کلید عمومی (env TOROB_PUBLIC_KEY یا fallback رسمی ترب). */
export function verifyTorobToken(
  token: unknown,
  expectedAud: string | string[],
  nowSec?: number
): TorobJwtResult {
  return verifyTorobTokenWithKey(token, expectedAud, {
    publicKey: getTorobJwtPublicKey(),
    nowSec,
  })
}

// ─── TOROB-FULL مرحله ۱ — ارزیابی بر اساس حالت (off | log | enforce) ──────────

export type TorobJwtStatus =
  | "off"
  | "valid"
  | "missing_token"
  | "bad_token_version"
  | TorobJwtRejectReason

export interface TorobJwtEvalInput {
  mode: TorobJwtMode
  token: unknown
  tokenVersion: unknown
  /** مقادیر مجاز aud (سمت سرور): TOROB_AUD و api_hostname — Host/X-Forwarded-Host قابل جعل هستند و نباید باشند */
  audCandidates: string[]
  publicKey?: string
  nowSec?: number
}

export interface TorobJwtEval {
  mode: TorobJwtMode
  status: TorobJwtStatus
  /** فقط در enforce و توکن نامعتبر false می‌شود (در off/log همیشه true). */
  allowed: boolean
}

/**
 * ارزیابی درخواست ترب طبق TOROB_JWT_MODE:
 *  off     → بدون اعتبارسنجی (allowed=true, status=off)
 *  log     → اعتبارسنجی کن؛ نتیجه (حتی ناموفق) فقط لاگ می‌شود و رد نمی‌شوی
 *  enforce → هر نتیجه‌ای جز valid/off → allowed=false (مسیر = 401)
 * هیچ‌وقت مقدار توکن چاپ نمی‌شود؛ فقط وضعیت/علت.
 */
export function evaluateTorobRequest(input: TorobJwtEvalInput): TorobJwtEval {
  const { mode } = input
  if (mode === "off") return { mode, status: "off", allowed: true }

  if (typeof input.token !== "string" || !input.token) {
    console.warn("[torob] jwt reject reason=missing_token")
    return { mode, status: "missing_token", allowed: mode === "log" }
  }

  if (
    input.tokenVersion !== undefined &&
    input.tokenVersion !== null &&
    String(input.tokenVersion) !== "1"
  ) {
    console.warn("[torob] jwt reject reason=bad_token_version")
    return { mode, status: "bad_token_version", allowed: mode === "log" }
  }

  const res = verifyTorobTokenWithKey(input.token, input.audCandidates, {
    // اگر کلیدی داده نشد، از TOROB_PUBLIC_KEY (یا fallback رسمی ترب) استفاده کن.
    publicKey: input.publicKey ?? getTorobJwtPublicKey(),
    nowSec: input.nowSec,
  })
  if (res.ok) return { mode, status: "valid", allowed: true }
  return { mode, status: res.reason, allowed: mode === "log" }
}