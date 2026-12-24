import { Migration } from "@medusajs/framework/mikro-orm/migrations";

/**
 * F13.1 — جداول telegram_post_template و telegram_post_log
 * فقط افزاینده؛ به جداول موجود دست نمی‌زند.
 */
export class Migration20260824190001 extends Migration {
  override async up(): Promise<void> {
    // ── قالب پست ──
    this.addSql(`create table if not exists "telegram_post_template" ("id" text not null, "caption_template" text not null, "cta_text" text not null default '👇 برای خرید کلیک کنید', "parse_mode" text not null default 'HTML', "send_mode" text not null default 'auto', "max_images" integer not null default 5, "truncate_desc_at" integer not null default 300, "hashtags_enabled" boolean not null default true, "buttons" jsonb not null default '[]'::jsonb, "updated_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "telegram_post_template_pkey" primary key ("id"));`);

    // ── تاریخچه ارسال ──
    this.addSql(`create table if not exists "telegram_post_log" ("id" text not null, "product_id" text not null, "chat_id" text null, "message_id" text null, "album_message_ids" jsonb null, "status" text not null, "error_code" text null, "error_message" text null, "caption_length" integer null, "images_count" integer null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "telegram_post_log_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_post_log_product" ON "telegram_post_log" ("product_id", "created_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_telegram_post_log_deleted_at" ON "telegram_post_log" ("deleted_at") WHERE deleted_at IS NULL;`);

    // ── Seed idempotent (فقط اگر ردیف موجود نباشد) ──
    const caption = `🛍 {{title_hashtag}}

📦 کد محصول: #{{sku}}
{{#if options}}⬜️ {{options_label}}: {{options}}
{{/if}}{{#if has_discount}}💰 قیمت: <s>{{original_price}}</s> ← {{final_price}} تومان (تخفیف {{discount_percent}}٪)
{{else}}💰 قیمت: {{final_price}} تومان
{{/if}}📦 وضعیت: {{stock_status}}

📝 توضیحات:
{{short_description}}

🗂 دسته‌بندی: {{category_hashtags}}

🔗 لینک خرید: {{product_url}}`;

    this.addSql(`insert into "telegram_post_template" ("id", "caption_template", "cta_text", "parse_mode", "send_mode", "max_images", "truncate_desc_at", "hashtags_enabled", "buttons")
select 'default', '${caption.replace(/\\/g, "\\\\").replace(/'/g, "''")}', '👇 برای خرید کلیک کنید', 'HTML', 'auto', 5, 300, true,
'[
   {"key":"buy","enabled":true,"row":1,"order":1,"label":"🛒 خرید محصول","url":"{{product_url}}"},
   {"key":"call","enabled":true,"row":2,"order":1,"label":"📞 تماس","url":"https://aticomarket.com/contact"},
   {"key":"whatsapp","enabled":true,"row":2,"order":2,"label":"🟢 واتساپ","url":"https://wa.me/989000000000"},
   {"key":"instagram","enabled":true,"row":2,"order":3,"label":"📸 اینستاگرام","url":"https://instagram.com/aticomarket"},
   {"key":"etrust","enabled":true,"row":3,"order":1,"label":"🛡️ نماد اعتماد الکترونیکی","url":"https://aticomarket.com/enamad"}
]'::jsonb
where not exists (select 1 from "telegram_post_template" where "id" = 'default');`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "telegram_post_log" cascade;`);
    this.addSql(`drop table if exists "telegram_post_template" cascade;`);
  }
}