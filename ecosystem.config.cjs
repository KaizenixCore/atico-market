/**
 * PM2 ecosystem — Atico Market DEV environment (read-only preview).
 *
 * این فایل کاملاً مستقل از ecosystem.config.cjs تولید است.
 *  - نام اپ‌ها با پیشوند dev- شروع می‌شوند تا هرگز با اپ‌های
 *    production تداخل نداشته باشند.
 *  - cwd مطلقاً به /opt/atico/dev/my-medusa-store اشاره می‌کند.
 *  - پورت‌های DEV: storefront 8100، backend 9100، admin 3100.
 *  - سرویس‌ها فقط روی 127.0.0.1 گوش می‌دهند (host صریح).
 *  - این فایل محتوای حساسی ندارد؛ رمزها فقط در envهای خود هر
 *    اپ در مسیر DEV قرار دارند.
 *
 * روش اجرا (فقط این اپ‌ها):
 *   pm2 start /opt/atico/dev/ecosystem.dev.cjs
 *   pm2 stop   dev-storefront dev-backend dev-admin
 *   pm2 delete dev-storefront dev-backend dev-admin   (هرگز `pm2 delete all`)
 *
 * ممنوع: pm2 stop/restart/delete all یا دستور عمومی روی اپ‌های تولید.
 */

const BACKEND_CWD = "/opt/atico/dev/my-medusa-store/apps/backend"
const STOREFRONT_CWD = "/opt/atico/dev/my-medusa-store/apps/storefront"
const ADMIN_CWD = "/opt/atico/dev/my-medusa-store/apps/admin"

module.exports = {
  apps: [
    {
      name: "dev-backend",
      cwd: BACKEND_CWD,
      script: "npm",
      args: "run dev -- --port 9100 --host 127.0.0.1",
      env: {},
      max_memory_restart: "1G",
      min_uptime: "60s",
      max_restarts: 5,
      exp_backoff_restart_delay: 200,
      kill_timeout: 5000,
      time: true,
    },
    {
      name: "dev-storefront",
      cwd: STOREFRONT_CWD,
      script: "npm",
      args: "run dev -- -p 8100 -H 127.0.0.1",
      env: {},
      max_memory_restart: "1G",
      min_uptime: "60s",
      max_restarts: 5,
      exp_backoff_restart_delay: 200,
      kill_timeout: 5000,
      time: true,
    },
    {
      name: "dev-admin",
      cwd: ADMIN_CWD,
      script: "npm",
      // فلگ‌ها بعد از `--` به انتهای اسکریپت dev اضافه می‌شوند و چون Vite
      // در پردازش argv آخرین مقدار را برنده می‌داند، پورت/هاست صریح زیر
      // مقادیر پیش‌فرض package.json (3001/0.0.0.0) را بازنویسی می‌کنند.
      // --strictPort تضمین می‌کند که اگر 3100 اشغال بود، سرور به جای
      // انتخاب یک پورت دیگر، با خطا متوقف شود.
      args: "run dev -- --port 3100 --strictPort --host 127.0.0.1",
      env: {},
      max_memory_restart: "1G",
      min_uptime: "60s",
      max_restarts: 5,
      exp_backoff_restart_delay: 200,
      kill_timeout: 5000,
      time: true,
    },
  ],
}
