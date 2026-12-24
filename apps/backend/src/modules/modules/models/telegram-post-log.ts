import { model } from "@medusajs/framework/utils";

/**
 * F13.1 — تاریخچهٔ ارسال پست محصول (telegram_post_log).
 * جلوگیری از پست تکراری (dedup) و نمایش در پنل.
 */
export default model.define("telegram_post_log", {
  id: model.id({ prefix: "tplg" }).primaryKey(),
  product_id: model.text(),
  chat_id: model.text().nullable(),
  message_id: model.text().nullable(),
  album_message_ids: model.json().nullable(),
  status: model.text(), // sent | failed | skipped
  error_code: model.text().nullable(),
  error_message: model.text().nullable(),
  caption_length: model.number().nullable(),
  images_count: model.number().nullable(),
}).indexes([
  { name: "IDX_telegram_post_log_product", on: ["product_id", "created_at"] },
  {
    name: "IDX_telegram_post_log_deleted_at",
    on: ["deleted_at"],
    where: "deleted_at IS NULL",
  },
]);