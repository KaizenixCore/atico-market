import { model } from "@medusajs/framework/utils"
import ChatMessage from "./chat-message"

/**
 * ATICO-CHAT-P1 — گفتگوی چت (chat_conversation)
 *
 * مالکیت گفتگو از دو طریق ممکن است:
 *  - customer_id : شناسهٔ مشتری واردشده (وقتی کاربر لاگین کرده باشد)
 *  - guest_token : توکن تصادفی مهمان (crypto.randomBytes(32).hex)
 *
 * guest_token باید تصادفی و غیرقابل حدس باشد؛ هرگز شناسهٔ قابل پیش‌بینی
 * استفاده نمی‌شود. این توکن فقط سمت سرور و در کوکی HttpOnly نگهداری می‌شود.
 *
 * status (ماشین حالت):
 *  - ai_active        : مشاور هوش مصنوعی فعال (فاز ۱ خاموش است)
 *  - awaiting_operator: مشتری درخواست انسان کرده و در انتظار است
 *  - operator_active  : اپراتور در حال پاسخ‌گویی
 *  - closed           : گفتگو بسته شده
 *
 * در فاز ۱ ai_enabled همواره false است و AI متصل نیست.
 */
export default model.define("chat_conversation", {
  id: model.id({ prefix: "chatc" }).primaryKey(),
  customer_id: model.text().nullable(),
  guest_token: model.text().nullable(),
  guest_display_name: model.text().nullable(),
  subject: model.text().nullable(),
  status: model
    .enum(["ai_active", "awaiting_operator", "operator_active", "closed"])
    .default("awaiting_operator"),
  ai_enabled: model.boolean().default(false),
  assigned_admin_id: model.text().nullable(),
  last_message_at: model.dateTime().nullable(),
  unread_customer: model.number().default(0),
  unread_admin: model.number().default(0),
  metadata: model.json().nullable(),
  messages: model.hasMany(() => ChatMessage, {
    mappedBy: "conversation",
  }),
}).cascades({
  delete: ["messages"],
}).indexes([
  {
    name: "IDX_chat_conversation_guest_token_unique",
    on: ["guest_token"],
    unique: true,
    where: "guest_token IS NOT NULL AND deleted_at IS NULL",
  },
  {
    name: "IDX_chat_conversation_customer_id",
    on: ["customer_id"],
    where: "customer_id IS NOT NULL AND deleted_at IS NULL",
  },
  {
    name: "IDX_chat_conversation_status",
    on: ["status"],
    where: "deleted_at IS NULL",
  },
  {
    name: "IDX_chat_conversation_last_message_at",
    on: ["last_message_at"],
    where: "deleted_at IS NULL",
  },
])
