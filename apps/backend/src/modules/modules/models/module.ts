import { model } from "@medusajs/framework/utils"

/**
 * ماژول‌های قابل فعال‌سازی فروشگاه (ربات تلگرام، ترب و...)
 *
 * این جدول صرفاً «معرّف ماژول‌ها» را نگه می‌دارد؛ برای افزودن یک ماژول
 * جدید کافی است یک رکورد با INSERT به این جدول اضافه شود تا در پنل
 * ادمین ظاهر شود (بدون نیاز به تغییر کد فرانت).
 */
export default model.define("module", {
  id: model.id({ prefix: "modl" }).primaryKey(),
  key: model.text().searchable(),
  name: model.text(),
  description: model.text().nullable(),
  icon: model.text().nullable(),
  is_active: model.boolean().default(false),
  config: model.json().nullable(),
}).indexes([
  {
    name: "IDX_module_key_uq",
    on: ["key"],
    unique: true,
    where: "deleted_at IS NULL",
  },
])