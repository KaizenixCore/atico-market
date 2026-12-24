import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { readFileSync, existsSync, writeFileSync, mkdirSync, renameSync, chmodSync } from "fs"
import { join } from "path"
import jwt from "jsonwebtoken"
import { consumeOtpIpLimit, verifyOtpCode } from "../../../../../lib/sms/otp-security"

interface SmsSettings {
  activeProvider: string;
  serviceStatus: { smsEnabled: boolean; loginSmsEnabled: boolean; };
  providers: { [providerId: string]: { apiKey?: string; senderNumber?: string; baseUrl?: string; patterns?: Record<string, string>; }; };
  otp: { codeLength: number; validitySeconds: number; resendWaitSeconds: number; maxFailedAttempts: number; resendLimitEnabled: boolean; failedAttemptLimitEnabled: boolean; };
}

interface OtpRecord { phone: string; codeHash: string; attempts: number; expiresAt: number; lastResendAt?: number; }
interface OtpStorage { [phoneKey: string]: OtpRecord; }

const OTP_STORAGE_DIR = process.env.MEDUSA_STORAGE_DIR ? join(process.env.MEDUSA_STORAGE_DIR) : join(process.cwd(), ".local-storage")

function getSettingsPath(): string { return join(OTP_STORAGE_DIR, "sms-settings.json") }
function getOtpStoragePath(): string { return join(OTP_STORAGE_DIR, "otp-storage.json") }

function loadSettings(): SmsSettings | null {
  try { if (existsSync(getSettingsPath())) return JSON.parse(readFileSync(getSettingsPath(), "utf-8")) } catch {}
  return null
}
function loadOtpStorage(): OtpStorage { try { if (existsSync(getOtpStoragePath())) return JSON.parse(readFileSync(getOtpStoragePath(), "utf-8")) } catch {} return {} }
function saveOtpStorage(storage: OtpStorage): void {
  if (!existsSync(OTP_STORAGE_DIR)) mkdirSync(OTP_STORAGE_DIR, { recursive: true, mode: 0o700 })
  const file = getOtpStoragePath()
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temp, JSON.stringify(storage), { encoding: "utf-8", mode: 0o600, flag: "wx" })
  renameSync(temp, file)
  chmodSync(file, 0o600)
}

function toE164(phone: string): string {
  const clean = phone.trim().replace(/[\s\-\(\)]/g, "")
  if (clean.startsWith("+")) return clean
  if (clean.startsWith("00")) return "+" + clean.slice(2)
  if (clean.startsWith("0")) return "+98" + clean.slice(1)
  return "+" + clean
}
function isIranianMobile(phone: string): boolean {
  const clean = phone.trim().replace(/[\s\-\(\)]/g, "")
  return /^(\+98|0|98)?9\d{9}$/.test(clean)
}
function normalizePhoneForStorage(phone: string): string { return toE164(phone) }
export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  try {
    const ipRetryMs = consumeOtpIpLimit(req, "otp-verify", 60, 5 * 60 * 1000)
    if (ipRetryMs > 0) {
      res.setHeader("Retry-After", String(Math.ceil(ipRetryMs / 1000)))
      res.status(429).json({ success: false, message: "تعداد درخواست‌ها بیش از حد مجاز است." })
      return
    }
    const jwtSecret = process.env.JWT_SECRET
    if (!jwtSecret || jwtSecret.length < 32) {
      res.status(503).json({ success: false, message: "تنظیم امن ورود در سرور کامل نیست." })
      return
    }
    console.log("[BACKEND-OTP-VERIFY] Route hit")
    const body = (req.body || {}) as { phone?: string; code?: string }
    let { phone, code } = body

    if (!phone || typeof phone !== "string" || phone.trim() === "") {
      res.status(400).json({ success: false, message: "لطفاً شماره موبایل خود را وارد کنید." })
      return
    }
    if (!code || typeof code !== "string" || !/^\d{6,8}$/.test(code.trim())) {
      res.status(400).json({ success: false, message: "لطفاً کد تایید را وارد کنید." })
      return
    }

    phone = phone.trim().replace(/[\s\-\(\)]/g, "")
    if (!isIranianMobile(phone)) {
      res.status(400).json({ success: false, message: "شماره موبایل معتبر نیست." })
      return
    }

    const e164Phone = toE164(phone)
    const phoneKey = normalizePhoneForStorage(e164Phone)
    const cleanCode = code.trim()

    const settings = loadSettings()
    if (!settings) { res.status(500).json({ success: false, message: "خطای سیستمی." }); return }

    const otpSettings = settings.otp || { maxFailedAttempts: 5, failedAttemptLimitEnabled: true, validitySeconds: 120 }
    const maxFailedAttempts = Math.max(3, Math.min(10, Math.floor(Number(otpSettings.maxFailedAttempts) || 5)))
    const otpStorage = loadOtpStorage()
    const record = otpStorage[phoneKey]

    if (!record) {
      res.status(400).json({ success: false, message: "کد تایید نامعتبر یا منقضی شده است." })
      return
    }
    // Security limit is server-enforced; an admin setting must not disable OTP brute-force protection.
    if (record.attempts >= maxFailedAttempts) {
      delete otpStorage[phoneKey]; saveOtpStorage(otpStorage)
      res.status(429).json({ success: false, message: "تعداد تلاش‌ها بیش از حد مجاز است.", locked: true })
      return
    }
    if (Date.now() > record.expiresAt) {
      delete otpStorage[phoneKey]; saveOtpStorage(otpStorage)
      res.status(400).json({ success: false, message: "کد تایید منقضی شده است." })
      return
    }

    if (!verifyOtpCode(cleanCode, record.codeHash, jwtSecret)) {
      record.attempts += 1
      otpStorage[phoneKey] = record
      saveOtpStorage(otpStorage)
      const remaining = maxFailedAttempts - record.attempts
      if (remaining <= 0) {
        delete otpStorage[phoneKey]; saveOtpStorage(otpStorage)
        res.status(429).json({ success: false, message: "تعداد تلاش‌ها بیش از حد مجاز است.", locked: true })
        return
      }
      res.status(400).json({ success: false, message: `کد اشتباه است. ${remaining} تلاش باقی‌مانده.` })
      return
    }

    // SUCCESS: Code verified - DELETE OTP RECORD IMMEDIATELY
    delete otpStorage[phoneKey]
    saveOtpStorage(otpStorage)

    // Resolve customer service
    const customerService = req.scope.resolve(Modules.CUSTOMER) as any

    let customer: any = null
    try {
      const customers = await customerService.listCustomers({ phone: e164Phone })
      if (customers && customers.length > 0) customer = customers[0]
    } catch (e: any) {
      try {
        const customers = await customerService.list({ phone: e164Phone })
        if (customers && customers.length > 0) customer = customers[0]
      } catch {}
    }

    let isNewUser = false
    const customerData = {
      phone: e164Phone,
      email: `${e164Phone.replace(/[^0-9]/g, "")}@mobile.atico.ir`,
      first_name: "کاربر",
      last_name: "",
    }

    if (!customer) {
      try {
        customer = await customerService.createCustomers({
          ...customerData,
          metadata: { registered_via: "otp", phone_verified: true },
        })
        isNewUser = true
      } catch (e: any) {
        try {
          customer = await customerService.create(customerData)
          isNewUser = true
        } catch (e2: any) {
          console.error("[BACKEND-OTP-VERIFY] All create methods failed:", e2.message)
          res.status(500).json({ success: false, message: "خطا در ایجاد حساب کاربری." })
          return
        }
      }
    }

    // ── G50: customer_welcome (D4) — فقط مشتری جدید، non-blocking ──
    // مستندات رسمی: customer.created فقط از workflow ها emit می‌شود، نه
    // createCustomers مستقیمِ این مسیر → بنابراین inline در همین جا.
    if (isNewUser && customer && !customer.metadata?.welcome_sms_sent) {
      try {
        const smsSend = await import("../../../../../lib/sms/send.js")
        const dispatchP = smsSend.dispatchSmsEvent(
          { eventKey: "customer_welcome", to: e164Phone, orderId: null, params: { name: customer.first_name || "کاربر" } },
          req.scope
        )
        const flagP = customerService
          .updateCustomers({
            selector: { id: customer.id },
            data: { metadata: { ...(customer.metadata || {}), welcome_sms_sent: true } },
          })
          .catch(() => null)
        // fire-and-forget: هیچ‌کدام ورود را قفل یا fail نمی‌کنند
        void Promise.allSettled([dispatchP, flagP]).then((results) => {
          const first = results[0]
          if (first.status === "fulfilled" && first.value && first.value.status !== "sent") {
            console.warn("[G50-WELCOME] dispatch:", JSON.stringify(first.value))
          }
        })
      } catch (err: any) {
        console.warn("[G50-WELCOME] inline error:", err?.message || err)
      }
    }

    // Generate JWT with Actor ID format that Medusa auth middleware expects
    // Medusa v2 expects: actor_id, actor_type in the JWT payload
    const token = jwt.sign(
      { 
        actor_id: customer.id,
        actor_type: "customer",
        auth_identity_id: customer.id, 
      },
      jwtSecret,
      { expiresIn: "7d" }
    )

    res.json({
      success: true,
      message: isNewUser ? "حساب کاربری شما ایجاد شد." : "ورود موفقیت‌آمیز بود.",
      token,
      customer: { 
        id: customer.id, 
        phone: e164Phone, 
        first_name: customer.first_name || "", 
        last_name: customer.last_name || "", 
        email: customer.email || "" 
      },
      isNewUser,
    })
  } catch (error: any) {
    console.error("[BACKEND-OTP-VERIFY] Error:", error?.message || error)
    res.status(500).json({ success: false, message: "خطای داخلی سرور." })
  }
}
