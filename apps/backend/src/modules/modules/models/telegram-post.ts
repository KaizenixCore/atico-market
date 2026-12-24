import { model } from "@medusajs/framework/utils";

/**
 * F13.2 PHASE 4 — نگاشت یکتای پست محصول (telegram_product_post).
 * برخلاف telegram_post_log (تاریخچه) این نگاشت یک ردیف به ازای هر (product_id, chat_id) است
 * تا «ویرایش همان پست» (upsert) ممکن شود، نه پست تکراری.
 */
export default model.define("telegram_product_post", {
  id: model.id({ prefix: "tpp" }).primaryKey(),
  product_id: model.text(),
  chat_id: model.text(),
  bot_id: model.text().nullable(),
  album_message_ids: model.json().nullable(),
  buttons_message_id: model.number().nullable(),
  reply_message_id: model.number().nullable(),
  message_id: model.text().nullable(),
  caption_hash: model.text().nullable(),
  media_hash: model.text().nullable(),
  keyboard_hash: model.text().nullable(),
  images_count: model.number().nullable(),
  plan: model.text().nullable(),
  last_status: model.text().nullable(),
  last_published_at: model.dateTime().nullable(),
  last_edited_at: model.dateTime().nullable(),
  revision: model.number().default(1),
}).indexes([
  { name: "IDX_telegram_product_post_product_chat", on: ["product_id", "chat_id"] },
  {
    name: "IDX_telegram_product_post_unique",
    on: ["product_id", "chat_id"],
    unique: true,
    where: "deleted_at IS NULL",
  },
  { name: "IDX_telegram_product_post_deleted_at", on: ["deleted_at"], where: "deleted_at IS NULL" },
]);