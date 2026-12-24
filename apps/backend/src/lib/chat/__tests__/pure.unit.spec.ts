/**
 * ATICO-CHAT-P1 — unit spec برای منطق خالص چت (بدون DB).
 *
 * این تست‌ها فقط توابع lib/chat/pure.ts را پوشش می‌دهند:
 *  - escapeHtml (XSS)
 *  - validateMessageContent (empty / too long / wrong type)
 *  - normalizeClientId (idempotency key)
 *  - ownsConversation (مالکیت گفتگو)
 *  - canCustomerSend / transitionOnRequestHuman (ماشین حالت)
 *  - validateGuestToken (قالب توکن مهمان — فقط ساختار، نه احراز هویت)
 *  - deriveGuestDisplayName (نام نمایشی مهمان)
 *
 * ⚠️ این تست‌ها معادل تأیید امنیت کامل سرویس یا idempotency در
 * دیتابیس نیستند. آن‌ها به اتصال DB و اجرای migration نیاز دارند که
 * در این گام مجاز نیست. رفتار سرویس (ChatModuleService.appendMessage)
 * به‌صورت جداگانه و پس از راه‌اندازی محیط تست قابل بررسی است.
 */
import {
  escapeHtml,
  validateMessageContent,
  normalizeClientId,
  ownsConversation,
  canCustomerSend,
  transitionOnRequestHuman,
  systemMessageRequestHuman,
  validateGuestToken,
  deriveGuestDisplayName,
  computeIsOpenNow,
  MAX_MESSAGE_LENGTH,
  MAX_GUEST_NAME_LENGTH,
  GUEST_TOKEN_HEX_LENGTH,
  DEFAULT_GUEST_DISPLAY_NAME,
} from "../pure"

describe("chat/pure — escapeHtml", () => {
  it("کاراکترهای خطرناک HTML را escape می‌کند", () => {
    expect(escapeHtml(`<script>alert(1)</script>`)).toBe(
      "&lt;script&gt;alert(1)&lt;&#47;script&gt;"
    )
  })

  it("کوتیشن و اسلچ را escape می‌کند", () => {
    expect(escapeHtml(`"onmouseover="x`)).toBe(
      "&quot;onmouseover=&quot;x"
    )
    expect(escapeHtml(`href='/x'`)).toBe("href=&#39;&#47;x&#39;")
  })

  it("امپرساند را قبل از بقیه escape می‌کند (ترتیب مهم است)", () => {
    expect(escapeHtml("&lt;")).toBe("&amp;lt;")
  })

  it("کاراکترهای کنترلی و null byte را حذف می‌کند", () => {
    expect(escapeHtml("a\u0000b")).toBe("ab")
    expect(escapeHtml("x\u0008y")).toBe("xy")
    expect(escapeHtml("ok\u000B")).toBe("ok")
  })

  it("ورودی غیررشته‌ای را به رشته خالی تبدیل می‌کند", () => {
    expect(escapeHtml(null as unknown as string)).toBe("")
    expect(escapeHtml(undefined as unknown as string)).toBe("")
  })

  it("متن فارسی سالم را تغییر نمی‌دهد", () => {
    expect(escapeHtml("سلام، این یک پیام عادی است")).toBe(
      "سلام، این یک پیام عادی است"
    )
  })
})

describe("chat/pure — validateMessageContent", () => {
  it("متن معتبر را trim‌شده برمی‌گرداند", () => {
    const r = validateMessageContent("  سلام دنیا  ")
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toBe("سلام دنیا")
  })

  it("متن خالی را رد می‌کند", () => {
    const r = validateMessageContent("   ")
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.code).toBe("EMPTY")
  })

  it("متن خیلی طولانی را رد می‌کند", () => {
    const r = validateMessageContent("x".repeat(MAX_MESSAGE_LENGTH + 1))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.code).toBe("TOO_LONG")
  })

  it("مقطع مرز طول دقیقاً مجاز را می‌پذیرد", () => {
    const r = validateMessageContent("x".repeat(MAX_MESSAGE_LENGTH))
    expect(r.ok).toBe(true)
  })

  it("نوع غیررشته‌ای را رد می‌کند", () => {
    const r = validateMessageContent(12345)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.code).toBe("INVALID_TYPE")
  })

  it("null را رد می‌کند", () => {
    const r = validateMessageContent(null)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.code).toBe("INVALID_TYPE")
  })
})

describe("chat/pure — normalizeClientId", () => {
  it("کلید معتبر را trim می‌کند", () => {
    expect(normalizeClientId("  abc-123  ")).toBe("abc-123")
  })

  it("کلید خالی را null می‌کند", () => {
    expect(normalizeClientId("   ")).toBeNull()
  })

  it("نوع غیررشته‌ای را null می‌کند", () => {
    expect(normalizeClientId(42)).toBeNull()
    expect(normalizeClientId(null)).toBeNull()
    expect(normalizeClientId(undefined)).toBeNull()
  })

  it("کلید طولانی‌تر از سقف را null می‌کند", () => {
    expect(normalizeClientId("x".repeat(101))).toBeNull()
  })

  it("کلید با طول سقف پذیرفته می‌شود", () => {
    expect(normalizeClientId("x".repeat(100))).toBe("x".repeat(100))
  })
})

describe("chat/pure — ownsConversation", () => {
  const conv = {
    customer_id: "cus_123",
    guest_token: "tok_abc",
  }

  it("مشتری با customer_id مطابق مالک است", () => {
    expect(
      ownsConversation({ conversation: conv, customerId: "cus_123" })
    ).toBe(true)
  })

  it("مشتری با customer_id متفاوت مالک نیست", () => {
    expect(
      ownsConversation({ conversation: conv, customerId: "cus_999" })
    ).toBe(false)
  })

  it("مهمان با guest_token مطابق مالک است", () => {
    expect(
      ownsConversation({ conversation: conv, guestToken: "tok_abc" })
    ).toBe(true)
  })

  it("مهمان با guest_token متفاوت مالک نیست", () => {
    expect(
      ownsConversation({ conversation: conv, guestToken: "tok_xxx" })
    ).toBe(false)
  })

  it("بدون هیچ شناسه‌ای مالکیت رد می‌شود", () => {
    expect(ownsConversation({ conversation: conv })).toBe(false)
  })

  it("توکن خالی هرگز مالکیت نمی‌سازد", () => {
    expect(
      ownsConversation({ conversation: conv, guestToken: "" })
    ).toBe(false)
  })

  it("گفتگوی بدون مالک با مشتری null رد می‌شود", () => {
    const orphan = { customer_id: null, guest_token: null }
    expect(
      ownsConversation({ conversation: orphan, customerId: "cus_1" })
    ).toBe(false)
  })

  it("ترکیب مشتری لاگین‌شده روی گفتگوی مهمان رد می‌شود", () => {
    const guestConv = { customer_id: null, guest_token: "tok_abc" }
    expect(
      ownsConversation({
        conversation: guestConv,
        customerId: "cus_123",
      })
    ).toBe(false)
  })
})

describe("chat/pure — ماشین حالت", () => {
  it("گفتگوی باز امکان ارسال دارد", () => {
    expect(canCustomerSend("awaiting_operator")).toBe(true)
    expect(canCustomerSend("operator_active")).toBe(true)
    expect(canCustomerSend("ai_active")).toBe(true)
  })

  it("گفتگوی بسته‌شده ارسال را رد می‌کند", () => {
    expect(canCustomerSend("closed")).toBe(false)
  })

  it("درخواست انسان به awaiting_operator ختم می‌شود", () => {
    expect(transitionOnRequestHuman("ai_active")).toBe("awaiting_operator")
    expect(transitionOnRequestHuman("operator_active")).toBe(
      "awaiting_operator"
    )
    expect(transitionOnRequestHuman("awaiting_operator")).toBe(
      "awaiting_operator"
    )
  })

  it("درخواست انسان روی گفتگوی بسته‌شده بی‌اثر است", () => {
    expect(transitionOnRequestHuman("closed")).toBe("closed")
  })

  it("پیام سیستمی درخواست انسان ثابت است", () => {
    expect(systemMessageRequestHuman()).toBe("کاربر درخواست مشاور انسانی کرد")
  })
})

describe("chat/pure — validateGuestToken", () => {
  it("توکن با طول و قالب درست را می‌پذیرد", () => {
    expect(validateGuestToken("a".repeat(GUEST_TOKEN_HEX_LENGTH))).toBe(true)
    expect(validateGuestToken("0123456789abcdef".repeat(4))).toBe(true)
  })

  it("توکن کوتاه را رد می‌کند", () => {
    expect(validateGuestToken("a".repeat(GUEST_TOKEN_HEX_LENGTH - 1))).toBe(
      false
    )
    expect(validateGuestToken("")).toBe(false)
  })

  it("توکن طولانی‌تر از طول دقیق را رد می‌کند", () => {
    expect(validateGuestToken("a".repeat(GUEST_TOKEN_HEX_LENGTH + 1))).toBe(
      false
    )
  })

  it("کاراکتر غیر hex را رد می‌کند", () => {
    expect(validateGuestToken("g".repeat(GUEST_TOKEN_HEX_LENGTH))).toBe(false)
    // مولد فقط hex کوچک تولید می‌کند، پس حروف بزرگ هم رد می‌شوند.
    expect(validateGuestToken("A".repeat(GUEST_TOKEN_HEX_LENGTH))).toBe(false)
    expect(
      validateGuestToken(`${"a".repeat(GUEST_TOKEN_HEX_LENGTH - 1)}-`)
    ).toBe(false)
  })

  it("ورودی غیررشته‌ای را رد می‌کند", () => {
    expect(validateGuestToken(null)).toBe(false)
    expect(validateGuestToken(undefined)).toBe(false)
    expect(validateGuestToken(12345)).toBe(false)
    expect(validateGuestToken({ token: "x" })).toBe(false)
    expect(validateGuestToken(["a".repeat(GUEST_TOKEN_HEX_LENGTH)])).toBe(false)
  })
})

describe("chat/pure — deriveGuestDisplayName", () => {
  it("فضاهای اضافی را جمع می‌کند", () => {
    expect(deriveGuestDisplayName("  نگار   محمدی  ")).toBe("نگار محمدی")
  })

  it("رشته خالی را به نام پیش‌فرض تبدیل می‌کند", () => {
    expect(deriveGuestDisplayName("   ")).toBe(DEFAULT_GUEST_DISPLAY_NAME)
    expect(deriveGuestDisplayName("")).toBe(DEFAULT_GUEST_DISPLAY_NAME)
  })

  it("ورودی غیررشته‌ای را به نام پیش‌فرض تبدیل می‌کند", () => {
    expect(deriveGuestDisplayName(null)).toBe(DEFAULT_GUEST_DISPLAY_NAME)
    expect(deriveGuestDisplayName(undefined)).toBe(DEFAULT_GUEST_DISPLAY_NAME)
    expect(deriveGuestDisplayName(42)).toBe(DEFAULT_GUEST_DISPLAY_NAME)
    expect(deriveGuestDisplayName({ name: "x" })).toBe(
      DEFAULT_GUEST_DISPLAY_NAME
    )
  })

  it("نام بلندتر از سقف را کوتاه می‌کند", () => {
    const long = "م".repeat(MAX_GUEST_NAME_LENGTH + 10)
    expect(deriveGuestDisplayName(long).length).toBe(MAX_GUEST_NAME_LENGTH)
  })

  it("نام با دقیقاً طول سقف را تغییر نمی‌دهد", () => {
    const exact = "م".repeat(MAX_GUEST_NAME_LENGTH)
    expect(deriveGuestDisplayName(exact)).toBe(exact)
  })

  it("کاراکترهای کنترلی را حذف می‌کند", () => {
    expect(deriveGuestDisplayName("a\u0000b\u0008c")).toBe("abc")
  })
})

/**
 * S3 — computeIsOpenNow.
 *
 * تاریخ‌ها به‌صورت explicit UTC ساخته می‌شوند؛ تهران = UTC+03:30 (بدون DST).
 * شنبهٔ واقعی: 2026-10-17 (ساعت 10:00 تهران ⇐ 06:30 UTC).
 */
describe("chat/pure — computeIsOpenNow", () => {
  const HOURS = {
    saturday: { enabled: true, from: "09:00", to: "21:00" },
    sunday: { enabled: true, from: "09:00", to: "21:00" },
    friday: { enabled: false, from: "09:00", to: "12:00" },
  }
  const base = {
    is_enabled: true,
    timezone: "Asia/Tehran",
    business_hours: HOURS as Record<string, unknown>,
  }

  it("a) شنبه 10:00 تهران با بازهٔ 09:00-21:00 ⇒ true", () => {
    expect(computeIsOpenNow(base, new Date(Date.UTC(2026, 9, 17, 6, 30)))).toBe(true)
  })

  it("b) شنبه 21:00 دقیق ⇒ false (مرز to بسته است)", () => {
    expect(computeIsOpenNow(base, new Date(Date.UTC(2026, 9, 17, 17, 30)))).toBe(false)
  })

  it("c) شنبه 08:59 ⇒ false (قبل از from)", () => {
    expect(computeIsOpenNow(base, new Date(Date.UTC(2026, 9, 17, 5, 29)))).toBe(false)
  })

  it("d) روزِ disabled (جمعه) ⇒ false", () => {
    // جمعه 2026-10-16 ساعت 10:00 تهران ⇐ 06:30 UTC؛ جمعه در HOURS disabled است
    expect(computeIsOpenNow(base, new Date(Date.UTC(2026, 9, 16, 6, 30)))).toBe(false)
  })

  it("e) is_enabled=false ⇒ false حتی داخل بازه", () => {
    expect(
      computeIsOpenNow(
        { ...base, is_enabled: false },
        new Date(Date.UTC(2026, 9, 17, 6, 30))
      )
    ).toBe(false)
  })

  it("f) business_hours=null ⇒ true", () => {
    expect(
      computeIsOpenNow(
        { ...base, business_hours: null },
        new Date(Date.UTC(2026, 9, 17, 6, 30))
      )
    ).toBe(true)
    expect(computeIsOpenNow({ is_enabled: true }, new Date())).toBe(true)
  })

  it("g) جمعه 22:00 UTC ⇐ شنبه 01:30 تهران ⇒ روز شنبه تشخیص داده می‌شود", () => {
    const friday22utc = new Date(Date.UTC(2026, 9, 16, 22, 0))
    const hours = {
      friday: { enabled: true, from: "01:00", to: "02:00" },
      saturday: { enabled: true, from: "01:00", to: "02:00" },
    }
    // اگر روز اشتباه (جمعه/UTC) گرفته شود یا ساعت UTC استفاده شود، false می‌شود.
    expect(
      computeIsOpenNow(
        { is_enabled: true, timezone: "Asia/Tehran", business_hours: hours },
        friday22utc
      )
    ).toBe(true)
    // و بازهٔ فقط-شنبهٔ 09:00-21:00 در همان لحظه ⇒ false (ساعت 01:30 خارج است)
    expect(computeIsOpenNow(base, friday22utc)).toBe(false)
  })

  it("timezone نامعتبر ⇒ throw نمی‌کند و با Asia/Tehran حساب می‌کند", () => {
    expect(
      computeIsOpenNow(
        { ...base, timezone: "Mars/Tehran" },
        new Date(Date.UTC(2026, 9, 17, 6, 30))
      )
    ).toBe(true)
  })
})
