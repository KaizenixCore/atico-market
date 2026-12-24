// Initial records from the module migrations. Existing rows, including disabled
// and soft-deleted modules, retain their configuration and status.
export const MODULE_CATALOG_SQL = `
INSERT INTO public.module (id, key, name, description, icon, is_active)
SELECT item.* FROM (VALUES
  ('modl_telegram_bot', 'telegram_bot', 'ربات تلگرام', 'اتصال فروشگاه به تلگرام برای اطلاع‌رسانی و فروش', 'send', false),
  ('modl_torob', 'torob', 'ترب', 'همگام‌سازی قیمت و موجودی کالاها با ترب', 'shopping-bag', false),
  ('modl_content_engine', 'content_engine', 'موتور محتوا', 'مدیریت صفحات، برگه‌ها و بخش‌های صفحهٔ اصلی', 'layout-widget', false)
) AS item(id, key, name, description, icon, is_active)
WHERE NOT EXISTS (SELECT FROM public.module AS current WHERE current.key = item.key)
ON CONFLICT DO NOTHING;
`
