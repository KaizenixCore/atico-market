import { model } from "@medusajs/framework/utils";

/**
 * G50 — لاگ ارسال پیامک (sms_log)
 *
 * تک‌منبع حقیقت برای وضعیت هر ارسال + پایهٔ idempotency رویدادها.
 * created_at/updated_at/deleted_at به‌صورت خودکار توسط DML اضافه می‌شوند.
 *
 * unique جزئی (event_key, order_id) WHERE order_id IS NOT NULL:
 * هر رویداد برای هر سفارش فقط یک بار ارسال می‌شود (otp_login با
 * order_id = null از این قاعده مستثناست).
 */
export default model.define("sms_log", {
  id: model.id({ prefix: "sms" }).primaryKey(),
  event_key: model.text(),
  to: model.text(),
  provider: model.text().nullable(),
  pattern_code: model.text().nullable(),
  params: model.json().nullable(),
  status: model.enum(["queued", "sent", "failed", "skipped"]).default("queued"),
  provider_message_id: model.text().nullable(),
  error_code: model.text().nullable(),
  error_message: model.text().nullable(),
  order_id: model.text().nullable(),
}).indexes([
  {
    name: "IDX_sms_log_event_order_unique",
    on: ["event_key", "order_id"],
    unique: true,
    where: "order_id IS NOT NULL AND deleted_at IS NULL",
  },
  { name: "IDX_sms_log_created_at", on: ["created_at"], where: "deleted_at IS NULL" },
  { name: "IDX_sms_log_status", on: ["status"], where: "deleted_at IS NULL" },
  { name: "IDX_sms_log_event_key", on: ["event_key"], where: "deleted_at IS NULL" },
]);
