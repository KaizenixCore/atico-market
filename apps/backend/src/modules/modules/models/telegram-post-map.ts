import { model } from "@medusajs/framework/utils";

/**
 * F13.3 — نگاشت یکتای پست محصول (telegram_post_map).
 * single source برای (product_id, chat_id) با bot_id برای ادیت همان پست.
 */
export default model.define("telegram_post_map", {
  id: model.id({ prefix: "tpm" }).primaryKey(),
  product_id: model.text(),
  chat_id: model.text(),
  bot_id: model.text().nullable(),
  album_message_ids: model.json().nullable(),
  reply_message_id: model.number().nullable(),
  buttons_message_id: model.number().nullable(),
  caption_hash: model.text().nullable(),
  media_hash: model.text().nullable(),
  keyboard_hash: model.text().nullable(),
  images_count: model.number().nullable(),
  plan: model.text().nullable(),
  last_status: model.text().nullable(),
  revision: model.number().default(1),
  // ══ F13.5 PHASE 1 — Channel Truth ══
  channel_state: model.text().default("unknown"), // present|deleted|foreign_bot|no_access|unknown
  verified_at: model.dateTime().nullable(),
  verify_error: model.text().nullable(),
  previous_message_ids: model.json().nullable(),
}).indexes([
  { name: "IDX_telegram_post_map_product_chat", on: ["product_id", "chat_id"], unique: true, where: "deleted_at IS NULL" },
  { name: "IDX_telegram_post_map_bot", on: ["bot_id"], where: "deleted_at IS NULL" },
  { name: "IDX_telegram_post_map_deleted_at", on: ["deleted_at"], where: "deleted_at IS NULL" },
  { name: "IDX_telegram_post_map_channel_state", on: ["channel_state"], where: "deleted_at IS NULL" },
]);