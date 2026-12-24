import { model } from "@medusajs/framework/utils"
import ChatConversation from "./chat-conversation"

/**
 * ATICO-CHAT-P1 — پیام یک گفتگو (chat_message)
 *
 * role:
 *  - customer : پیام مشتری/مهمان
 *  - operator : پاسخ اپراتور انسانی (مدیر)
 *  - system   : پیام سیستمی (مثلاً «گفتگو به اپراتور تحویل داده شد»)
 *
 * content_html نسخهٔ escape‌شدهٔ امن برای رندر در مرورگر است؛
 * محتوای خام (content) هرگز مستقیم در UI رندر نمی‌شود.
 *
 * client_message_id کلید یکیت برای idempotency است تا تلاش مجدد
 * مرورگر روی قطعی شبکه، پیام تکراری ثبت نکند.
 *
 * created_at/updated_at/deleted_at خودکار توسط DML افزوده می‌شوند.
 */
export default model.define("chat_message", {
  id: model.id({ prefix: "chatm" }).primaryKey(),
  conversation: model.belongsTo(() => ChatConversation, {
    mappedBy: "messages",
  }),
  role: model.enum(["customer", "operator", "system"]),
  content: model.text(),
  content_html: model.text().nullable(),
  status: model.enum(["sent", "delivered", "failed"]).default("sent"),
  client_message_id: model.text().nullable(),
}).indexes([
  {
    name: "IDX_chat_message_conv_client_unique",
    on: ["conversation_id", "client_message_id"],
    unique: true,
    where: "client_message_id IS NOT NULL AND deleted_at IS NULL",
  },
  {
    name: "IDX_chat_message_conversation_id",
    on: ["conversation_id"],
    where: "deleted_at IS NULL",
  },
  {
    name: "IDX_chat_message_created_at",
    on: ["created_at"],
    where: "deleted_at IS NULL",
  },
])
