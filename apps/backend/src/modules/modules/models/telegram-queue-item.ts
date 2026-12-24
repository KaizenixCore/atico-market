import { model } from "@medusajs/framework/utils";

/**
 * صف ارسال محصولات به کانال تلگرام.
 *
 * نکته: product_id از نوع text است — در Medusa v2 همه شناسه‌ها رشته‌ای‌اند
 * (مانند prod_xxx) و ذخیره‌ی آن‌ها در ستون int مجاز نیست.
 *
 * وضعیت‌ها: pending | sent | failed | skipped
 */
export default model.define("telegram_queue_item", {
  id: model.id({ prefix: "modq" }).primaryKey(),
  product_id: model.text(),
  title: model.text(),
  thumbnail: model.text().nullable(),
  handle: model.text().nullable(),
  status: model.text().default("pending"),
  send_attempts: model.number().default(0),
  last_error: model.text().nullable(),
  telegram_message_id: model.text().nullable(),
  chat_id: model.text().nullable(),
  sent_at: model.dateTime().nullable(),
}).indexes([
  { name: "IDX_telegram_queue_product_id", on: ["product_id"] },
  { name: "IDX_telegram_queue_status", on: ["status"] },
  {
    name: "IDX_telegram_queue_deleted_at",
    on: ["deleted_at"],
    where: "deleted_at IS NULL",
  },
]);