/**
 * ATICO-CHAT-P1 — دادهٔ آزمایشی برای پیش‌نمایش پنل مدیریت چت.
 *
 * ⚠️ آزمایشی: این گفتگوها و پیام‌ها از یک منبع محلی ثابت می‌آیند.
 * هیچ API‌ای صدا زده نمی‌شود و هیچ پاسخی ذخیره نمی‌شود.
 */

export type ChatStatus = "ai_active" | "awaiting_operator" | "operator_active" | "closed"

export interface PreviewMessage {
  id: string
  role: "customer" | "operator" | "system"
  content: string
  createdAt: string
}

export interface PreviewConversation {
  id: string
  displayName: string
  isGuest: boolean
  subject: string | null
  status: ChatStatus
  unread: number
  lastMessageAt: string
  channel: "site"
  messages: PreviewMessage[]
}

export const STATUS_LABEL: Record<ChatStatus, string> = {
  ai_active: "مشاور هوشمند",
  awaiting_operator: "در انتظار اپراتور",
  operator_active: "اپراتور فعال",
  closed: "بسته‌شده",
}

export const STATUS_CLASSES: Record<ChatStatus, string> = {
  ai_active: "bg-violet-100 text-violet-700 border-violet-200",
  awaiting_operator: "bg-amber-100 text-amber-700 border-amber-200",
  operator_active: "bg-emerald-100 text-emerald-700 border-emerald-200",
  closed: "bg-slate-100 text-slate-500 border-slate-200",
}

export const PREVIEW_CONVERSATIONS: PreviewConversation[] = [
  {
    id: "chatc_001",
    displayName: "نگار محمدی",
    isGuest: false,
    subject: "استعلام قیمت ماشین لباسشویی",
    status: "operator_active",
    unread: 2,
    lastMessageAt: "2026-10-08T14:20:00Z",
    channel: "site",
    messages: [
      {
        id: "s1",
        role: "system",
        content: "گفتگو شروع شد.",
        createdAt: "2026-10-08T14:02:00Z",
      },
      {
        id: "m1",
        role: "customer",
        content: "سلام، ماشین لباسشویی یونیوا ۸ کیلو موجود هست؟",
        createdAt: "2026-10-08T14:05:10Z",
      },
      {
        id: "m2",
        role: "operator",
        content: "سلام وقت بخیر ✅ بله، موجود است. رنگ سفید و طوسی.",
        createdAt: "2026-10-08T14:06:30Z",
      },
      {
        id: "m3",
        role: "customer",
        content: "قیمت و زمان ارسالش چقدره؟",
        createdAt: "2026-10-08T14:20:00Z",
      },
    ],
  },
  {
    id: "chatc_002",
    displayName: "مهمان ۹۸۹۱",
    isGuest: true,
    subject: "نحوهٔ استفاده از کد تخفیف",
    status: "awaiting_operator",
    unread: 1,
    lastMessageAt: "2026-10-08T13:40:00Z",
    channel: "site",
    messages: [
      {
        id: "s1",
        role: "system",
        content: "کاربر درخواست مشاور انسانی کرد.",
        createdAt: "2026-10-08T13:35:00Z",
      },
      {
        id: "m1",
        role: "customer",
        content: "کد تخفیف آتیکو را کجا وارد کنم؟",
        createdAt: "2026-10-08T13:40:00Z",
      },
    ],
  },
  {
    id: "chatc_003",
    displayName: "علی رضایی",
    isGuest: false,
    subject: "پیگیری سفارش #۲۳۱۰",
    status: "closed",
    unread: 0,
    lastMessageAt: "2026-10-07T18:05:00Z",
    channel: "site",
    messages: [
      {
        id: "m1",
        role: "customer",
        content: "سفارشم کی ارسال میشه؟",
        createdAt: "2026-10-07T17:50:00Z",
      },
      {
        id: "m2",
        role: "operator",
        content: "سفارش شما امروز عصر تحویل باربری می‌شود ✅",
        createdAt: "2026-10-07T18:05:00Z",
      },
    ],
  },
]

export function lastMessagePreview(conv: PreviewConversation): string {
  const last = conv.messages[conv.messages.length - 1]
  if (!last) return "—"
  const prefix = last.role === "customer" ? "" : "شما: "
  const text = last.content.length > 44 ? last.content.slice(0, 44) + "…" : last.content
  return prefix + text
}

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])
}

export function formatPreviewTime(iso: string): string {
  try {
    const d = new Date(iso)
    const hh = d.getHours().toString().padStart(2, "0")
    const mm = d.getMinutes().toString().padStart(2, "0")
    return `${toPersianDigits(hh)}:${toPersianDigits(mm)}`
  } catch {
    return ""
  }
}
