import { model } from "@medusajs/framework/utils";

/**
 * F13.1 — قالب پست محصول تلگرام (تک‌ردیفی id='default').
 * caption_template و buttons از پنل قابل ویرایش‌اند (بدون restart).
 */
export default model.define("telegram_post_template", {
  id: model.text().primaryKey(),
  caption_template: model.text(),
  cta_text: model.text().default("👇 برای خرید کلیک کنید"),
  parse_mode: model.text().default("HTML"), // HTML | MarkdownV2
  send_mode: model.text().default("auto"), // auto | album | single | text
  max_images: model.number().default(5),
  truncate_desc_at: model.number().default(300),
  hashtags_enabled: model.boolean().default(true),
  buttons: model.json().default([] as any),
  updated_by: model.text().nullable(),
});