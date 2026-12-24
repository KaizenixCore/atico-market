import { MedusaService } from "@medusajs/framework/utils"
import {
  InjectManager,
  InjectTransactionManager,
  MedusaContext,
} from "@medusajs/framework/utils"
import type { Context } from "@medusajs/framework/types"
import ChatConversation from "./models/chat-conversation"
import ChatMessage from "./models/chat-message"
import ChatSetting from "./models/chat-setting"
import {
  escapeHtml,
  ownsConversation,
  validateMessageContent,
  type ChatRole,
  type ChatStatus,
} from "../../lib/chat/pure"

/**
 * تصویر یک پیام برای پاسخ API (بدون فیلد پنهان یا حساس).
 */
export interface CustomerMessageSnapshot {
  id: string
  conversation_id: string
  role: ChatRole
  content: string
  content_html: string | null
  status: "sent" | "delivered" | "failed"
  client_message_id: string | null
  created_at: string | null
}

/** خروجی appendCustomerMessage: پیام به‌اضافهٔ اینکه درج تازه بود یا تکراری. */
export interface AppendedCustomerMessage {
  message: CustomerMessageSnapshot
  /** true: پیام جدید درج شد (201) — false: پیام موجود بازگردانده شد (200/409). */
  created: boolean
}

/** مرجع یک گفتگو پس از اثبات مالکیت. */
export interface OwnedConversationRef {
  id: string
  status: ChatStatus
}

/** حداقل فیلدهای یک ردیف گفتگو که مالکیت و وضعیت آن بررسی می‌شود. */
interface ConversationOwnershipRow {
  id: string
  customer_id: string | null
  guest_token: string | null
  status: ChatStatus
  unread_admin: number
}

class ChatModuleService extends MedusaService({
  ChatConversation,
  ChatMessage,
  ChatSetting,
}) {
  /**
   * S1 — خواندن ردیف تنظیمات چت (singleton).
   *
   * الگوی site-settings: take: 1؛ اگر ردیفی وجود نداشته باشد null
   * برمی‌گردد تا route مقادیر پیش‌فرض را بدون خطا برگرداند.
   *
   * نکتهٔ نام‌گذاری: متد نوشتاریِ upsert «saveChatSettings» است نه
   * updateChatSettings، چون MedusaService برای همین مدل از قبل
   * updateChatSettings/listChatSettings را می‌سازد؛ بازتعریف آن‌ها
   * امضای تولیدی را می‌شکست (تداخل typecheck) و فراخوانی بازگشتی می‌شد.
   */
  async getChatSettings(): Promise<Record<string, any> | null> {
    const rows = await this.listChatSettings({}, { take: 1 })
    return (rows?.[0] as Record<string, any> | undefined) ?? null
  }

  /**
   * S1 — upsert ردیف تنظیمات چت: اگر ردیف هست به‌روزرسانی، وگرنه ساخت.
   * فقط فیلدهای موجود در body پذیرفته می‌شوند (لیست مجاز در route است).
   */
  /** S1 — upsert ردیف تنظیمات چت: اگر ردیف هست به‌روزرسانی، وگرنه ساخت.
   * فقط فیلدهای موجود در body پذیرفته می‌شوند (لیست مجاز در route است).
   * اگر ستون ai_timeout_sec در جدول chat_setting وجود نداشته باشد (بدون migration),
   * مقدار آن در فیلد JSON business_hours ذخیره می‌شود.
   */
  async saveChatSettings(data: Record<string, any>): Promise<Record<string, any> | null> {
    const existing = await this.getChatSettings()

    // ai_timeout_sec: اگر ستون وجود نداشته باشد، در business_hours (JSON) نگه‌داری شود.
    const aiTimeout = data.ai_timeout_sec
    const hasTimeout = aiTimeout !== undefined && aiTimeout !== null
    let payload: Record<string, any> = { ...data }
    if (hasTimeout) {
      delete payload.ai_timeout_sec
    }

    if (existing?.id) {
      try {
        const updated = await this.updateChatSettings({
          selector: { id: existing.id },
          data: payload,
        })
        const row = (updated?.[0] as Record<string, any> | undefined) ?? null
        if (hasTimeout && row) {
          await this.persistAiTimeoutInJson(existing.id, aiTimeout)
        }
        return row
      } catch (error: any) {
        const msg = String(error?.message || error)
        if (/ai_timeout_sec/i.test(msg) || /column/i.test(msg)) {
          const merged: Record<string, any> = { ...data }
          const bh = typeof existing?.business_hours === "object" && existing.business_hours
            ? { ...existing.business_hours }
            : {}
          if (hasTimeout) bh.ai_timeout_sec = aiTimeout
          merged.business_hours = bh
          const updated = await this.updateChatSettings({
            selector: { id: existing.id },
            data: merged,
          })
          return (updated?.[0] as Record<string, any> | undefined) ?? null
        }
        throw error
      }
    }
    const created = await this.createChatSettings(payload)
    const row = (Array.isArray(created) ? created[0] : created) as Record<string, any> | null
    if (hasTimeout && row) {
      await this.persistAiTimeoutInJson(row.id, aiTimeout)
    }
    return row
  }

  /** ذخیره ai_timeout_sec در business_hours (JSON) وقتی ستون مستقیم وجود ندارد. */
  private async persistAiTimeoutInJson(id: string, value: number | null): Promise<void> {
    try {
      const row = await this.getChatSettings()
      const existingBH = row && typeof row.business_hours === "object" && row.business_hours
        ? { ...row.business_hours }
        : {}
      existingBH.ai_timeout_sec = value
      await this.updateChatSettings({
        selector: { id },
        data: { business_hours: existingBH },
      })
    } catch {
      // نادیده گرفتن: خطا در ذخیره ثانویه چت را विभाजی نمی‌کند
    }
  }


  /** ── AI‑Nutzung (in‑Memory, Dev, ohne Migration) ────────────────────── */
  private static readonly AI_USAGE = new Map<
    string,
    { date: string; prompt_tokens: number; completion_tokens: number; total_tokens: number }
  >()
  private static AI_USAGE_ID = 0

  /** Speichert einen AI‑Antwort‑Nutzungsdatensatz (wird von ai-responder aufgerufen). */
  async recordAiUsage(args: {
    conversation_id: string
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }): Promise<void> {
    const today = new Date().toISOString().slice(0, 10)
    ChatModuleService.AI_USAGE.set(
      String(ChatModuleService.AI_USAGE_ID++),
      {
        date: today,
        prompt_tokens: args.prompt_tokens ?? 0,
        completion_tokens: args.completion_tokens ?? 0,
        total_tokens: args.total_tokens ?? 0,
      }
    )
  }

  /** Gibt gezählte Requests und summierte Tokens für heute und diesen Monat zurück. */
  async getAiUsage(): Promise<{
    requests_today: number
    tokens_today: { prompt: number; completion: number; total: number }
    requests_this_month: number
    tokens_this_month: { prompt: number; completion: number; total: number }
  }> {
    const now = new Date()
    const today = now.toISOString().slice(0, 10)
    const month = now.toISOString().slice(0, 7) // "YYYY-MM"

    let reqToday = 0
    let pToday = 0
    let cToday = 0
    let tToday = 0
    let reqMonth = 0
    let pMonth = 0
    let cMonth = 0
    let tMonth = 0

    for (const u of ChatModuleService.AI_USAGE.values()) {
      if (u.date === today) {
        reqToday += 1
        pToday += u.prompt_tokens
        cToday += u.completion_tokens
        tToday += u.total_tokens
      }
      if (u.date.slice(0, 7) === month) {
        reqMonth += 1
        pMonth += u.prompt_tokens
        cMonth += u.completion_tokens
        tMonth += u.total_tokens
      }
    }

    return {
      requests_today: reqToday,
      tokens_today: { prompt: pToday, completion: cToday, total: tToday },
      requests_this_month: reqMonth,
      tokens_this_month: { prompt: pMonth, completion: cMonth, total: tMonth },
    }
  }

  /**
   * اثبات مالکیت یک گفتگو با توکن مهمان.
   *
   * فقط کوکی atico_chat_guest_token (از طریق route ارسال می‌شود) در برابر
   * guest_token ذخیره‌شده تطبیق داده می‌شود. اختصاص در هیچ‌کدام از حالت‌های
   * «گفتگو نیست» / «توکن نامعتبر» / «مالکیت نادرست» از بیرون قابل تشخیص
   * نیست: همه null برمی‌گردند و route برای همه 404 یکسان می‌فرستد.
   */
  @InjectManager()
  async resolveOwnedConversation(
    args: { conversationId: string; guestToken: string | null },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<OwnedConversationRef | null> {
    if (typeof args.guestToken !== "string" || args.guestToken.length === 0) {
      return null
    }

    const conversations = await this.listChatConversations(
      { id: args.conversationId },
      { take: 1 },
      sharedContext
    )
    const row = (conversations[0] ?? null) as
      | ConversationOwnershipRow
      | null
    if (!row) return null

    if (
      !ownsConversation({
        conversation: {
          customer_id: row.customer_id,
          guest_token: row.guest_token,
        },
        guestToken: args.guestToken,
      })
    ) {
      return null
    }

    return { id: row.id, status: row.status }
  }

  /**
   * یافتن پیام موجود بر اساس کلید یکیت (conversation_id, client_message_id).
   *
   * خواندن خالص است: تراکنشی باز نمی‌کند و هیچ writeای انجام نمی‌دهد.
   * route از این متد برای بررسی تکرار پیش از درج استفاده می‌کند و همین
   * متد برای بازخوانیِ پس از نقض یکیت (در تراکنشی تازه) هم استفاده
   * می‌شود — به همین دلیل any context ورودی هرگز تراکنشِ abortشده را
   * به اشتراک نمی‌گذارد: هر فراخوانی زمینهٔ مستقل خود را می‌سازد.
   */
  @InjectManager()
  async findCustomerMessageByClientKey(
    args: { conversationId: string; clientMessageId: string },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<CustomerMessageSnapshot | null> {
    const messages = await this.listChatMessages(
      {
        conversation_id: args.conversationId,
        client_message_id: args.clientMessageId,
      },
      { take: 1 },
      sharedContext
    )
    const message = messages[0] ?? null
    return message ? toMessageSnapshot(message) : null
  }

  /**
   * لیست پیام‌های یک گفتگو (برای polling ویجت) با snapshot عمومی.
   *
   * مالکیت: مثل appendCustomerMessage این متد خودش مالکیت را بررسی
   * نمی‌کند — caller (route GET) باید ابتدا resolveOwnedConversation را
   * گرفته باشد. خروجی فقط CustomerMessageSnapshot است (بدون توکن، هش
   * یا فیلد داخلی)، دقیقاً همان شکلی که POST برمی‌گرداند.
   *
   * ترتیب پایدار: created_at ASC سپس id ASC — رکوردهای هم‌زمان (تایم‌استمپ
   * یکسان) هم ترتیب تعریف‌شدهٔ یکسان دارند.
   *
   * سقف تعداد: یک ردیف بیشتر از سقف خوانده می‌شود تا has_more بدون شمارش
   * کل تشخیص داده شود؛ صفحه‌بندی offset-based است (limit/offset از route).
   *
   * خواندن خالص است: هیچ نوشتنی (شمارندهٔ خوانده‌نشده یا last_message_at)
   * انجام نمی‌شود.
   */
  @InjectManager()
  async listCustomerMessages(
    args: {
      conversationId: string
      limit: number
      offset: number
    },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<{
    messages: CustomerMessageSnapshot[]
    has_more: boolean
  }> {
    const rows = await this.listChatMessages(
      {
        conversation_id: args.conversationId,
      },
      {
        take: args.limit + 1,
        skip: args.offset,
        order: { created_at: "ASC", id: "ASC" },
      },
      sharedContext
    )
    const list = Array.isArray(rows) ? rows : []
    const hasMore = list.length > args.limit
    const page = hasMore ? list.slice(0, args.limit) : list
    return {
      messages: page.map((row) => toMessageSnapshot(row)),
      has_more: hasMore,
    }
  }

  /**
   * افزودن پیام مشتری به یک گفتگو، همراه با idempotency.
   *
   * قرارداد مالکیت: این متد خودش مالکیت را بررسی نمی‌کند — caller (route)
   * باید پیش از فراخوانی، resolveOwnedConversation را گرفته باشد. نوع
   * content به‌صورت unknown پذیرفته می‌شود و دوباره با helper خالص اعتبارسنجی
   * می‌شود (دفاع در عمق).
   *
   * هم‌زمانی: کلید یکیت (conversation_id, client_message_id) در دیتابیس
   * (ایندکس IDX_chat_message_conv_client_unique) محافظ vote نهایی است.
   * اگر دو درخواست هم‌زمان با یک کلید برسند:
   *   - برنده: یک تراکنش واحد (پیام + به‌روزرسانی گفتگو) را commit می‌کند.
   *   - بازنده: کل تراکنشش (پیام و شمارنده‌ها و last_message_at) rollback
   *     می‌شود — هیچ اثر جزئی باقی نمی‌ماند — سپس این متد در یک زمینهٔ
   *     تازه فقط می‌خواند و همان پیام برنده را برمی‌گرداند. در نتیجه
   *     پیام دوبار درج نمی‌شود و شمارندهٔ unread_admin دقیقاً یک بار
   *     اعمال می‌شود.
   *
   * نکتهٔ امنیت retry: نقض یکیت روی هر کنسترینت دیگری (مثلاً primary key)
   * هرگز به‌عنوان «تکرار موفق» تفسیر نمی‌شود — فقط نقض روی همین ایندکس
   * idempotency به بازخوانی منجر می‌شود (isClientIdempotencyViolation).
   */
  @InjectManager()
  async appendCustomerMessage(
    args: {
      conversationId: string
      content: unknown
      clientMessageId: string | null
    },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<AppendedCustomerMessage> {
    try {
      const message = await this.appendCustomerMessage_(args, sharedContext)
      return { message, created: true }
    } catch (error) {
      // نقض یکیتِ کلید idempotency یعنی درخواستی دیگر همین کلید را درج
      // کرده است. تراکنش قبلاً rollback شده و لازم است درخواست در
      // تراکنشی تازه دوباره خوانده شود — بازخوانی داخل تراکنش
      // abortشده غیرممکن است. نقض یکیت نامرتبط دوباره throw می‌شود.
      if (
        args.clientMessageId &&
        isUniqueViolation(error) &&
        isClientIdempotencyViolation(error)
      ) {
        const existing = await this.findCustomerMessageByClientKey({
          conversationId: args.conversationId,
          clientMessageId: args.clientMessageId,
        })
        if (existing) {
          // بازگرداندن پیام موجود؛ تصمیم 200 در برابر 409 بر اساس
          // تطابق محتوا در route گرفته می‌شود.
          return { message: existing, created: false }
        }
      }
      throw error
    }
  }

  /**
   * @internal پیاده‌سازی درج پیام مشتری داخل یک تراکنش واقعی Medusa.
   *
   * دو نوشتن در همان تراکنش انجام می‌شوند — یا هر دو commit می‌شوند یا
   * هیچ‌کدام:
   *   ۱) درج پیام مشتری.
    *   ۲) یک UPDATE اتمیک روی گفتگو: unread_admin = unread_admin + 1 و
    *      last_message_at = GREATEST(COALESCE(last_message_at, now()),
    *      now()). این یک دستور واحد است؛ PostgreSQL خودش روی ردیف قفل
    *      می‌گیرد و اتمیک اجرا می‌کند. بر خلاف read-modify-write،
    *      نیازی به خواندن مقدار قبلی نیست؛ پیام‌های متفاوتِ هم‌زمان
    *      هرگز یک افزایش از دست نمی‌دهند و last_message_at عقب نمی‌رود
    *      (now() زمان شروع تراکنش است؛ GREATEST مقدار بزرگ‌تر را حفظ
    *      می‌کند).
   *
   * تصمیم دربارهٔ unread_customer: این شمارنده «پیام‌های خوانده‌نشدهٔ
   * مشتری» (پاسخ‌های اپراتور/سیستمی که مشتری ندیده است) را نشان می‌دهد.
   * ارسال پیام به‌تنهایی اثبات نمی‌کند که مشتری پاسخ‌های قبلی را خوانده
   * است، بنابراین این متد در مسیر ارسال آن را تغییر نمی‌دهد. صفر کردن این
   * شمارنده یک اکشن «علامت‌گذاری به‌عنوان خوانده‌شده» است که با
   * resetUnreadFor موجود انجام می‌شود و به مرحلهٔ فهرست‌کردن پیام‌ها
   * تعلق دارد، نه ارسال. به همین دلیل این متد به هیچ وجه به unread_customer دست
   * نمی‌زند.
   */
  @InjectTransactionManager()
  async appendCustomerMessage_(
    args: {
      conversationId: string
      content: unknown
      clientMessageId: string | null
    },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<CustomerMessageSnapshot> {
    const validation = validateMessageContent(args.content)
    if (!validation.ok) {
      const err = new Error(validation.message) as Error & { code: string }
      err.code = validation.code
      throw err
    }

    // ۱) درج پیام مشتری. content_html نسخهٔ escape‌شدهٔ امن برای رندر است.
    const message = await this.createChatMessages(
      {
        conversation_id: args.conversationId,
        role: "customer",
        content: validation.value,
        content_html: escapeHtml(validation.value),
        status: "sent",
        client_message_id: args.clientMessageId,
      },
      sharedContext
    )

    // ۲) افزایش اتمیک شمارندهٔ پیام‌های خوانده‌نشدهٔ اپراتور + به‌روزرسانی last_message_at،
    //    در همان تراکنش. اگر ردیف گفتگو در همین لحظه از بین رفته باشد
    //    (ردیف را WHERE نمی‌گیرد) UPDATE صفر ردیف لمس می‌کند و پیام
    //    بی‌اساس ثبت می‌ماند.
    await bumpConversationForCustomerMessage(
      args.conversationId,
      sharedContext.transactionManager
    )

    return toMessageSnapshot(message)
  }

  /**
   * افزودن پیام اپراتور (پاسخ واقعی ادمین) به یک گفتگو — ماندگار در دیتابیس.
   *
   * در یک تراکنش واحد:
   *  ۱) درج پیام با role=operator (content_html escape‌شده برای رندر امن).
   *  ۲) به‌روزرسانی اتمیک گفتگو: unread_customer + 1 (مشتری پاسخ را ندیده)،
   *     last_message_at و در صورت liveness، وضعیت operator_active.
   *     (unread_admin عمداً صفر نمی‌شود: پاسخ اپراتور اثباتی نیست که او
   *     همهٔ پیام‌های قبلی مشتری را دیده است.)
   *
   * idempotency: مانند appendCustomerMessage، کلید (conversation_id,
   * client_message_id) با ایندکس یکیت محافظ نهایی است. تلاش مجدد با همان
   * کلید و محتوای یکسان، پیام موجود را با created=false برمی‌گرداند
   * (ریپلی شمارنده‌ها را دوباره افزایش نمی‌دهد: تراکنش درج روی نقض یکیت
   * rollback می‌شود). کلید یکسان با محتوای متفاوت با 409 در route گزارش
   * می‌شود.
   *
   * قرارداد: این متد خودش وجود گفتگو و بازبودن آن را بررسی نمی‌کند — caller
   * (route ادمین) باید پیش از فراخوانی 404/400 لازم را داده باشد. content
   * دوباره با helper خالص اعتبارسنجی می‌شود (دفاع در عمق).
   */
  @InjectTransactionManager()
  async appendOperatorMessage(
    args: {
      conversationId: string
      content: unknown
      clientMessageId: string | null
    },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<AppendedCustomerMessage> {
    try {
      const message = await this.appendOperatorMessage_(args, sharedContext)
      return { message, created: true }
    } catch (error) {
      // نقض یکیتِ کلید idempotency یعنی درخواستی دیگر همین کلید را درج
      // کرده است. تراکنش قبلاً rollback شده و بازخوانی باید در زمینهٔ
      // تازه انجام شود (هرگز داخل تراکنش abortشده). نقض یکیت نامرتبط
      // دوباره throw می‌شود.
      if (
        args.clientMessageId &&
        isUniqueViolation(error) &&
        isClientIdempotencyViolation(error)
      ) {
        const existing = await this.findCustomerMessageByClientKey({
          conversationId: args.conversationId,
          clientMessageId: args.clientMessageId,
        })
        if (existing) {
          // بازگرداندن پیام موجود؛ تصمیم 200 در برابر 409 بر اساس
          // تطابق محتوا در route گرفته می‌شود.
          return { message: existing, created: false }
        }
      }
      throw error
    }
  }

  /**
   * @internal پیاده‌سازی درج پیام اپراتور داخل یک تراکنش واقعی Medusa.
   */
  @InjectTransactionManager()
  async appendOperatorMessage_(
    args: {
      conversationId: string
      content: unknown
      clientMessageId: string | null
    },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<CustomerMessageSnapshot> {
    const validation = validateMessageContent(args.content)
    if (!validation.ok) {
      const err = new Error(validation.message) as Error & { code: string }
      err.code = validation.code
      throw err
    }

    const message = await this.createChatMessages(
      {
        conversation_id: args.conversationId,
        role: "operator",
        content: validation.value,
        content_html: escapeHtml(validation.value),
        status: "sent",
        client_message_id: args.clientMessageId,
      },
      sharedContext
    )

    await bumpConversationForOperatorMessage(
      args.conversationId,
      sharedContext.transactionManager
    )

    return toMessageSnapshot(message)
  }

  /**
   * یافتن یا ساختنِ گفتگوی متعلق به یک توکن مهمان.
   *
   * قرارداد مالکیت: توکن ارائه‌شده فقط با guest_token ذخیره‌شده تطبیق
   * داده می‌شود. اگر گفتگویی با این توکن وجود نداشت، یک گفتگوی جدید و
   * خالی برای همان توکن ساخته می‌شود و هرگز گفتگوی شخص دیگری باز
   * نمی‌گردد. وضعیت اولیه (awaiting_operator در فاز ۱) از پیش‌فرض schema
   * می‌آید تا با تغییر فاز (فعال‌سازی AI) هماهنگ بماند.
   *
   * هم‌زمانی: اگر دو درخواست هم‌زمان با یک توکن رسیدند و هر دو قبل از
   * commit دیگری گفتگویی نیافتند، ایندکس یکیت IDX_chat_conversation_guest_token_unique
   * یکی از insertها را رد می‌کند؛ در آن صورت دوباره خوانده و همان ردیف
   * برمی‌گردد (الگوی INSERT-first + خطای ۲۳۵۰۵، مانند lib/sms).
   */
  async findOrCreateConversationByGuestToken(args: { guestToken: string }) {
    const token = args.guestToken

    const existing = await this.listChatConversations(
      { guest_token: token },
      { take: 1 }
    )
    if (existing.length > 0) return existing[0]

    try {
      const created = await this.createChatConversations({
        guest_token: token,
        // نام نمایشی در این مرحله دانسته نیست؛ مسیرهای بعدی می‌توانند
        // آن را از روی پروفایل مشتری پر کنند.
        guest_display_name: null,
        subject: null,
      })
      return Array.isArray(created) ? created[0] : created
    } catch (err) {
      if (isUniqueViolation(err)) {
        const retry = await this.listChatConversations(
          { guest_token: token },
          { take: 1 }
        )
        if (retry.length > 0) return retry[0]
      }
      throw err
    }
  }

  /**
   * به‌روزرسانی شمارنده‌های خوانده‌نشده.
   * وقتی یک نقش پیام می‌فرستد، شمارندهٔ نقطهٔ مقابل صفر می‌شود
   * و شمارندهٔ طرف فرستنده دست‌نخورده می‌ماند (پیام خودش خوانده شده است).
   */
  async resetUnreadFor(args: {
    conversationId: string
    reader: "customer" | "operator"
  }): Promise<void> {
    const data =
      args.reader === "customer"
        ? { unread_customer: 0 }
        : { unread_admin: 0 }

    try {
      await this.updateChatConversations({
        selector: { id: args.conversationId },
        data,
      })
    } catch {
      // best-effort
    }
  }

  /**
   * پایان گفتگو (close): وضعیت → closed.
   *
   * پایان «حل‌شده» است نه مسدودکردن: مشتری همچنان می‌تواند پیام بفرستد و
   * پیام جدید مشتری گفتگو را اتمیک باز می‌کند (bumpConversationForCustomerMessage).
   * ارسال اپراتور تا بازگشایی در route با 400 رد می‌شود.
   * ردیف حذف‌شده 404 است؛ close دوبارهٔ closed خطاست (ALREADY_CLOSED).
   */
  @InjectManager()
  async closeConversation(
    args: { conversationId: string },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<{ id: string; status: ChatStatus }> {
    const rows = (await this.listChatConversations(
      { id: args.conversationId },
      { take: 1 },
      sharedContext
    )) as Array<{ id: string; status: ChatStatus }>
    const row = rows[0]
    if (!row) {
      const err = new Error("گفتگو یافت نشد.") as Error & { code: string }
      err.code = "NOT_FOUND"
      throw err
    }
    if (row.status === "closed") {
      const err = new Error("این گفتگو از قبل پایان یافته است.") as Error & {
        code: string
      }
      err.code = "ALREADY_CLOSED"
      throw err
    }

    await this.updateChatConversations(
      { selector: { id: args.conversationId }, data: { status: "closed" } },
      sharedContext
    )
    return { id: args.conversationId, status: "closed" }
  }

  /**
   * بازگشایی گفتگوی پایان‌یافته: closed → operator_active.
   * فقط از closed مجاز است؛ از وضعیت فعال دیگر NOT_CLOSED (400 در route).
   */
  @InjectManager()
  async reopenConversation(
    args: { conversationId: string },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<{ id: string; status: ChatStatus }> {
    const rows = (await this.listChatConversations(
      { id: args.conversationId },
      { take: 1 },
      sharedContext
    )) as Array<{ id: string; status: ChatStatus }>
    const row = rows[0]
    if (!row) {
      const err = new Error("گفتگو یافت نشد.") as Error & { code: string }
      err.code = "NOT_FOUND"
      throw err
    }
    if (row.status !== "closed") {
      const err = new Error(
        "فقط گفتگوی پایان‌یافته قابل بازگشایی است."
      ) as Error & { code: string }
      err.code = "NOT_CLOSED"
      throw err
    }

    await this.updateChatConversations(
      {
        selector: { id: args.conversationId },
        data: { status: "operator_active" },
      },
      sharedContext
    )
    return { id: args.conversationId, status: "operator_active" }
  }

  /**
   * حذف نرم گفتگو (soft delete؛ cascade پیام‌ها از تعریف مدل).
   *
   * پس از حذف: همهٔ مسیرهای store و مسیر عادی ادمین 404 می‌گیرند (فیلتر
   * softDeletable framework)؛ فقط listDeletedConversations و restore
   * (استثنای ادمین) ردیف حذف‌شده را می‌بینند. حذف دائمی وجود ندارد.
   */
  @InjectManager()
  async softDeleteConversation(
    args: { conversationId: string },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<{ id: string }> {
    const rows = (await this.listChatConversations(
      { id: args.conversationId },
      { take: 1 },
      sharedContext
    )) as Array<{ id: string }>
    if (!rows[0]) {
      const err = new Error("گفتگو یافت نشد.") as Error & { code: string }
      err.code = "NOT_FOUND"
      throw err
    }
    // context در runtime پذیرفته می‌شود (medusa-internal-service.softDelete)
    // ولی تایپ تولیدشده امضای selector محدود دارد → cast کنترل‌شده.
    await (
      this as unknown as {
        softDeleteChatConversations: (
          s: { id: string },
          c: Context
        ) => Promise<unknown>
      }
    ).softDeleteChatConversations({ id: args.conversationId }, sharedContext)
    return { id: args.conversationId }
  }

  /**
   * بازیابی گفتگوی حذف‌شده (restore نرم‌حذف).
   *
   * رفتار تأییدشده با probe: repository.restore با withDeleted کار می‌کند
   * و فیلتر را دور می‌زند. اگر برای همان guest_token گفتگوی فعال دیگری
   * (deleted_at IS NULL) باشد، unique index مشروط اجازه نمی‌دهد (خطای
   * «already exists» از DB) → هم بررسی از پیش و هم unique violation در
   * حالت race به RESTORE_CONFLICT (409 بدون تغییر داده) ترجمه می‌شوند.
   */
  @InjectManager()
  async restoreConversation(
    args: { conversationId: string },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<{ id: string }> {
    const withDeleted = (await this.listChatConversations(
      { id: args.conversationId },
      { take: 1, withDeleted: true } as any,
      sharedContext
    )) as Array<{
      id: string
      guest_token: string | null
      deleted_at: unknown
    }>

    const row = withDeleted[0]
    if (!row) {
      const err = new Error("گفتگو یافت نشد.") as Error & { code: string }
      err.code = "NOT_FOUND"
      throw err
    }
    if (!row.deleted_at) {
      // از قبل فعال است — بازیابی چیزی برای انجام ندارد.
      return { id: args.conversationId }
    }

    if (typeof row.guest_token === "string" && row.guest_token.length > 0) {
      const active = (await this.listChatConversations(
        { guest_token: row.guest_token },
        { take: 1 },
        sharedContext
      )) as Array<{ id: string }>
      if (active.length > 0) {
        const err = new Error(
          "گفتگوی فعال دیگری برای همین بازدیدکننده وجود دارد؛ بازیابی این گفتگو ممکن نیست."
        ) as Error & { code: string }
        err.code = "RESTORE_CONFLICT"
        throw err
      }
    }

    try {
      // مانند softDelete: context در runtime پذیرفته می‌شود؛ تایپ محدود است.
      await (
        this as unknown as {
          restoreChatConversations: (
            s: { id: string },
            c: Context
          ) => Promise<unknown>
        }
      ).restoreChatConversations({ id: args.conversationId }, sharedContext)
    } catch (error) {
      // unique violation در حالت race → نقض تداخل؛ بدون تغییر داده.
      if (isUniqueViolation(error)) {
        const err = new Error(
          "گفتگوی فعال دیگری برای همین بازدیدکننده وجود دارد؛ بازیابی این گفتگو ممکن نیست."
        ) as Error & { code: string }
        err.code = "RESTORE_CONFLICT"
        throw err
      }
      throw error
    }
    return { id: args.conversationId }
  }

  /**
   * فهرست گفتگوهای حذف‌شده (فقط ادمین — برای بازیابی).
   *
   * SELECT خام با deleted_at IS NOT NULL (فیلتر framework لازم نیست چون
   * خودمان ردیف حذف‌شده می‌خواهیم). ترتیب: حذف‌های جدیدتر اول. خروجی فقط
   * فیلدهای لازم UI؛ guest_token و metadata هرگز برنمی‌گردند.
   */
  @InjectTransactionManager()
  async listDeletedConversations(
    args: { limit: number; offset: number },
    @MedusaContext() sharedContext: Context = {}
  ): Promise<
    Array<{
      id: string
      status: string
      subject: string | null
      guest_display_name: string | null
      customer_id: string | null
      last_message_at: string | null
      deleted_at: string | null
    }>
  > {
    const manager = sharedContext.transactionManager as
      | TransactionalSqlManager
      | undefined
    if (!manager || typeof manager.execute !== "function") {
      throw new Error(
        "خواندن فهرست حذف‌شده‌ها نیازمند مدیر تراکنش مشترک است."
      )
    }
    const rows = (await manager.execute(
      `SELECT "id", "status", "subject", "guest_display_name", "customer_id",
              "last_message_at", "deleted_at"
         FROM "chat_conversation"
        WHERE "deleted_at" IS NOT NULL
        ORDER BY "deleted_at" DESC, "id" DESC
        LIMIT ? OFFSET ?`,
      [args.limit, args.offset],
      "all"
    )) as Array<Record<string, unknown>>

    const toIso = (v: unknown): string | null =>
      v instanceof Date
        ? v.toISOString()
        : typeof v === "string" && v.length > 0
          ? v
          : null

    return rows.map((r) => ({
      id: String(r.id ?? ""),
      status: typeof r.status === "string" ? r.status : "closed",
      subject: typeof r.subject === "string" ? r.subject : null,
      guest_display_name:
        typeof r.guest_display_name === "string" ? r.guest_display_name : null,
      customer_id: typeof r.customer_id === "string" ? r.customer_id : null,
      last_message_at: toIso(r.last_message_at),
      deleted_at: toIso(r.deleted_at),
    }))
  }

  /**
   * خلاصهٔ آخرین پیام یک گفتگو (برای لیست پنل ادمین).
   * هیچ ارتباطی با sanitize ندارد — این فقط پیش‌نمایش متنی است.
   */
  static previewMessage(content: string, max = 60): string {
    const text = String(content ?? "").trim()
    if (text.length <= max) return text
    return text.slice(0, max).trimEnd() + "…"
  }
}

/**
 * تبدیل entity پیام به snapshot امن برای پاسخ API.
 * نوع ورودی عمداً غیرقابل‌اعتماد در نظر گرفته می‌شود: ماژول نباید
 * به شکل داخلی entity متکی باشد و فقط فیلدهای مورد نیاز UI را برمی‌دارد.
 */
function toMessageSnapshot(entity: any): CustomerMessageSnapshot {
  return {
    id: String(entity?.id ?? ""),
    conversation_id: String(entity?.conversation_id ?? ""),
    role: entity?.role ?? "customer",
    content: typeof entity?.content === "string" ? entity.content : "",
    content_html:
      typeof entity?.content_html === "string" ? entity.content_html : null,
    status: entity?.status ?? "sent",
    client_message_id:
      typeof entity?.client_message_id === "string"
        ? entity.client_message_id
        : null,
    created_at:
      entity?.created_at instanceof Date
        ? entity.created_at.toISOString()
        : entity?.created_at ?? null,
  }
}

export type { ChatRole, ChatStatus }
export default ChatModuleService

/**
 * حداقل رابط از SqlEntityManager برای اجرای SQL خام درون یک تراکنش.
 * قرارداد استخراجی (نه ارث‌بری) تا ماژول چت به پیاده‌سازی داخلی
 * MikroORM وابستگی نوع نگیرد.
 */
interface TransactionalSqlManager {
  execute<T = unknown>(
    queryOrKnex: string,
    params?: unknown[],
    method?: "all" | "get" | "run"
  ): Promise<T>
}

/**
 * افزایش اتمیک شمارندهٔ پیام‌های خوانده‌نشدهٔ اپراتور برای یک گفتگو،
 * همراه با به‌روزرسانی last_message_at — داخل همان تراکنش Medusa که
 * پیام در آن درج شده است (هم‌زمان با commit آن flush می‌شود).
 *
 * چرا UPDATE خام به‌جای updateChatConversations؟ شمارنده یک increase
  * نسبت به مقدار فعلی است (unread_admin + 1) و باید اتمیک باشد.
  * از طریق MedusaService یک مقدار ثابت می‌نویسد و نیازمند خواندن قبلی
 * است (read-modify-write بدون قفل → از دست رفتن افزایش‌ها در پیام‌های
 * متفاوت هم‌زمان). به‌جای آن یک UPDATE واحد صادر می‌کنیم که PostgreSQL
 * خودش روی ردیف قفل می‌گیرد و اتمیک اجرا می‌کند. em.execute روی
 * transactionManager موجود در sharedContext، تراکنشِ جاری را پاس می‌کند (تأیید در کد
 * SqlEntityManager.execute → driver.execute(ctx))؛ در نتیجه پیام و
 * شمارنده و last_message_at در یک تراکنش مشترک‌اند و rollback همگی را
 * با هم برمی‌گرداند.
 *
 * اگر transactionManager در دسترس نباشد (نباید رخ دهد چون
 * @InjectTransactionManager آن را تزریق می‌کند) خطا پرتاب می‌شود تا
 * هرگز یک نوشتن نیمه‌اتمیک انجام نشود.
 */
async function bumpConversationForCustomerMessage(
  conversationId: string,
  transactionManager: unknown
): Promise<void> {
  const manager = transactionManager as TransactionalSqlManager | undefined
  if (!manager || typeof manager.execute !== "function") {
    throw new Error(
      "به‌روزرسانی گفتگو نیازمند مدیر تراکنش مشترک است."
    )
  }

  await manager.execute(
    `UPDATE "chat_conversation"
        SET "unread_admin" = "unread_admin" + 1,
            "status" = CASE WHEN "status" = 'closed' THEN 'awaiting_operator' ELSE "status" END,
            "last_message_at" = GREATEST(COALESCE("last_message_at", now()), now()),
            "updated_at" = now()
     WHERE "id" = ? AND "deleted_at" IS NULL`,
    [conversationId],
    "run"
  )
}

/**
 * به‌روزرسانی اتمیک گفتگو هنگام پاسخ اپراتور — داخل همان تراکنش درج پیام.
 *
 *  - unread_customer + 1 : مشتری این پاسخ را هنوز ندیده است.
 *  - status: اگر گفتگو در انتظار اپراتور بود و بسته نشده، به operator_active
 *    می‌رود؛ وضعیت‌های دیگر (closed و …) دست‌نخورده می‌مانند.
 *  - last_message_at به‌صورت اتمیک به‌روز می‌شود.
 *
 * unread_admin عمداً تغییر نمی‌کند: پاسخ‌گویی اپراتور اثبات نمی‌کند که او
 * پیام‌های خوانده‌نشدهٔ قبلی مشتری را دیده است؛ صفرسازی اینجا خوانده‌نشده‌های
 * ندیده را می‌پوشاند. صفرسازی فقط از مسیر read endpoint انجام می‌شود.
 *
 * مانند helper مشتری، UPDATE واحد و خام است تا افزایش شمارنده در برابر
 * نوشتن‌های هم‌زمان گم نشود و هرگز نوشتن نیمه‌اتمیک رخ ندهد.
 */
async function bumpConversationForOperatorMessage(
  conversationId: string,
  transactionManager: unknown
): Promise<void> {
  const manager = transactionManager as TransactionalSqlManager | undefined
  if (!manager || typeof manager.execute !== "function") {
    throw new Error(
      "به‌روزرسانی گفتگو نیازمند مدیر تراکنش مشترک است."
    )
  }

  await manager.execute(
    `UPDATE "chat_conversation"
        SET "unread_customer" = "unread_customer" + 1,
            "status" = CASE WHEN "status" = 'awaiting_operator' THEN 'operator_active' ELSE "status" END,
            "last_message_at" = GREATEST(COALESCE("last_message_at", now()), now()),
            "updated_at" = now()
     WHERE "id" = ? AND "deleted_at" IS NULL`,
    [conversationId],
    "run"
  )
}

/**
 * جمع‌آوری اطلاعات خطای نقض یکیت از کل زنجیرهٔ خطاهای wrapشده
 * (pg → MikroORM DriverException → MedusaError). DriverException در
 * MikroORM تمام پروپرتی‌های خطای اصلی (code، constraint، detail) را
 * کپی می‌کند و dbErrorMapper مدوسا آن را به MedusaError با پیامی شامل
 * نام ستون‌ها تبدیل می‌کند — هر سه شکل در اینجا پوشش داده می‌شود.
 */
function collectUniqueViolationInfo(error: unknown): {
  isUnique: boolean
  constraint?: string
  detail?: string
  message?: string
} {
  const seen = new Set<unknown>()
  const info: {
    isUnique: boolean
    constraint?: string
    detail?: string
    message?: string
  } = { isUnique: false }

  const inspect = (candidate: unknown): void => {
    if (!candidate || typeof candidate !== "object") return
    if (seen.has(candidate)) return
    seen.add(candidate)

    const e = candidate as Record<string, any>

    // لایه ۱ — کد خطای پایدار پستگرس
    if (e.code === "23505" || e.errno === "23505" || e.sqlState === "23505") {
      info.isUnique = true
    }
    // لایه ۲ — نام کلاس/کنسترینت
    if (/unique(constraint|violation)/i.test(String(e.name || ""))) {
      info.isUnique = true
    }
    // لایه ۳ — متن پیام (نسخه‌های مختلف ORM/DB)
    const text = `${e.message || ""} ${e.detail || ""}`
    if (/duplicate key|already exists|unique constraint/i.test(text)) {
      info.isUnique = true
    }

    // مدرک کنسترینت — فقط مقادیر رشته‌ای معتبر ذخیره می‌شوند
    if (!info.constraint && typeof e.constraint === "string") {
      info.constraint = e.constraint
    }
    if (!info.detail && typeof e.detail === "string") {
      info.detail = e.detail
    }
    if (!info.message && typeof e.message === "string") {
      info.message = e.message
    }

    // پیمایش خطاهای wrapشده
    if (Array.isArray(e.errors)) {
      for (const nested of e.errors) inspect(nested)
    }
    inspect(e.cause)
    inspect(e.driverError)
    inspect(e.originalError)
  }

  inspect(error)
  return info
}

/**
 * تشخیص خطای نقض یکیت PostgreSQL (۲۳۵۰۵) — هم‌ساخت با
 * isDuplicateKeyError موجود در lib/sms/normalize.ts. کپی محلی تا ماژول
 * چت به ماژول پیامک وابستگی نگیرد.
 */
function isUniqueViolation(error: unknown): boolean {
  return collectUniqueViolationInfo(error).isUnique
}

/**
 * آیا خطای نقض یکیت دقیقاً روی کلید idempotency (conversation_id,
 * client_message_id) رخ داده است؟
 *
 * تشخیص صرف «نقض یکیت» کافی نیست: نقض یکیت روی هر کنسترینت دیگری
 * (مثلاً primary key یا یک ایندکس یکتای آینده) نباید به‌عنوان «تکرار
 * موفق» تفسیر شود تا idempotency اصلي نتواند خطاهای نامرتبط را پوشش
 * دهد. این تابع مدرک صریح می‌خواهد:
 *   - نام کنسترینت برابر IDX_chat_message_conv_client_unique باشد، یا
 *   - اگر نام موجود نباشد (شکل MedusaError تبدیل‌شده)، متن/detail خطا
 *     به هر دو ستون conversation_id و client_message_id اشاره کند.
 *
 * در نبود مدرک کافی (نقض یکیت تأیید شده ولی نام و ستون‌ها نامشخص)
 * false برمی‌گردد تا خطا به‌صورت original منتشر شود — یعنی retry
 * ناموفق و ۵۰۰، هرگز ۲۰۰/۴۰۹ اشتباه.
 */
function isClientIdempotencyViolation(error: unknown): boolean {
  const info = collectUniqueViolationInfo(error)
  if (!info.isUnique) return false

  if (info.constraint) {
    return info.constraint === "IDX_chat_message_conv_client_unique"
  }

  const text = `${info.message || ""} ${info.detail || ""}`
  return /conversation_id/i.test(text) && /client_message_id/i.test(text)
}
