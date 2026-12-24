import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "crypto";

/**
 * F13 PHASE 6 — رمزنگاری AES-256-GCM برای اعتبارنامه‌های تلگرام.
 *
 * کلید از env.TELEGRAM_SECRETS_KEY (hex 64 کاراکتر = 32 بایت) خوانده می‌شود.
 * فرمت ذخیره: base64(iv(12) | authTag(16) | ciphertext)
 * این helper هرگز مقدار را log/چاپ نمی‌کند.
 */

export function getSecretsKey(): Buffer | null {
  const hex = (process.env.TELEGRAM_SECRETS_KEY || "").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null;
  return Buffer.from(hex, "hex");
}

export function encryptSecret(plaintext: string): string | null {
  if (!plaintext) return null;
  const key = getSecretsKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptSecret(payload: string): string | null {
  if (!payload) return null;
  const key = getSecretsKey();
  if (!key) return null;
  try {
    const buf = Buffer.from(payload, "base64");
    if (buf.length < 28) return null; // iv(12)+tag(16) min
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null; // کلید تغییر کرده یا داده فاسد است → fallback به env
  }
}

/** ۸ کاراکتر اول sha256 — برای نمایش «فینگرپرینت» بدون لو دادن مقدار */
export function fingerprintSecret(value: string): string {
  if (!value) return "";
  return createHash("sha256").update(value).digest("hex").slice(0, 8);
}