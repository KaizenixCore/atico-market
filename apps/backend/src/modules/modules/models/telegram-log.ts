import { model } from "@medusajs/framework/utils";

/**
 * لاگ سبک رویدادهای مهم تلگرام (ارسال موفق، خطا، توکن نامعتبر و…).
 * Вербose / لاگ اضافه ذخیره نمی‌شود؛ فقط رویدادهای مهم.
 */
export default model.define("telegram_log", {
  id: model.id({ prefix: "tgl" }).primaryKey(),
  event_type: model.text(), // success | error | info
  event_name: model.text().nullable(),
  message: model.text().nullable(),
  detail: model.json().nullable(),
}).indexes([
  { name: "IDX_telegram_log_created_at", on: ["created_at"] },
  { name: "IDX_telegram_log_event_type", on: ["event_type"] },
  {
    name: "IDX_telegram_log_deleted_at",
    on: ["deleted_at"],
    where: "deleted_at IS NULL",
  },
]);