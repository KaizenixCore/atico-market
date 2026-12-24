import { model } from "@medusajs/framework/utils";

/**
 * F13 PHASE 6 — اعتبارنامه‌های تلگرام (رمزنگاری‌شده در DB).
 *
 * مقادیر حساس فقط به‌صورت رمزنگاری‌شده (AES-256-GCM) ذخیره می‌شوند.
 * فیلدهای غیرحساس: api_base, channel_id.
 * resolution order در سرویس: مقدار DB (با کلید TELEGRAM_SECRETS_KEY) → fallback به env.
 */
export default model.define("telegram_credential", {
  id: model.id({ prefix: "tgcr" }).primaryKey(),
  // این جدول تک‌ردیفه است؛ برای اطمینان یک اسلات ثابت داریم
  slot: model.text().unique(),
  bot_token_enc: model.text().nullable(),
  relay_secret_enc: model.text().nullable(),
  telegram_secrets_key_fp: model.text().nullable(),
  api_base: model.text().nullable(),
  channel_id: model.text().nullable(),
}).indexes([
  { name: "IDX_telegram_credential_slot", on: ["slot"] },
]);