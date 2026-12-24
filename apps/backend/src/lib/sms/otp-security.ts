import crypto from "node:crypto"

const ipWindows = new Map<string, number[]>()
const MAX_IP_BUCKETS = 10_000

export function createOtpCode(length: number): string {
  const digits = Math.max(6, Math.min(8, Math.floor(Number(length) || 6)))
  const value = crypto.randomInt(0, 10 ** digits)
  return String(value).padStart(digits, "0")
}

export function hashOtpCode(code: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(code).digest("hex")
}

export function verifyOtpCode(code: string, storedHash: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(storedHash)) return false
  const actual = Buffer.from(hashOtpCode(code, secret), "hex")
  const expected = Buffer.from(storedHash, "hex")
  return crypto.timingSafeEqual(actual, expected)
}

/** Local, per-process guard. Use a shared limiter when running multiple backend replicas. */
export function consumeOtpIpLimit(req: unknown, bucket: string, limit: number, windowMs: number): number {
  const request = req as { ip?: string; socket?: { remoteAddress?: string } }
  const ip = String(request.ip || request.socket?.remoteAddress || "unknown").slice(0, 128)
  const key = `${bucket}:${ip}`
  const now = Date.now()
  const hits = (ipWindows.get(key) || []).filter((time) => now - time < windowMs)
  if (hits.length >= limit) {
    ipWindows.set(key, hits)
    return Math.max(1, windowMs - (now - hits[0]))
  }
  if (!ipWindows.has(key) && ipWindows.size >= MAX_IP_BUCKETS) {
    ipWindows.delete(ipWindows.keys().next().value as string)
  }
  hits.push(now)
  ipWindows.set(key, hits)
  return 0
}
