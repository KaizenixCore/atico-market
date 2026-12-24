import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../modules/modules";

/**
 * F13 — Job زمان‌بند ارسال صف تلگرام.
 * هر دقیقه اجرا می‌شود ولی فقط در شرایط زیر کاری می‌کند:
 *  - ماژول telegram_bot فعال باشد
 *  - auto_send روشن باشد
 *  - channel_id تنظیم باشد
 *  - اگر schedule فعال باشد، فقط در ساعت‌های انتخاب‌شده (زمان ایران) اجرا شود
 */

const lastScheduledRuns = new Set<string>();

/** ساعت و دقیقه فعلی به وقت ایران: "HH:MM" */
function tehranHHMM(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Tehran",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const hour = parts.find((p) => p.type === "hour")?.value || "00";
    const minute = parts.find((p) => p.type === "minute")?.value || "00";
    return `${hour === "24" ? "00" : hour}:${minute}`;
  } catch {
    const iran = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Tehran" }));
    return `${String(iran.getHours()).padStart(2, "0")}:${String(
      iran.getMinutes()
    ).padStart(2, "0")}`;
  }
}

export default async function telegramDispatch(container: MedusaContainer): Promise<void> {
  try {
    const service = container.resolve(MODULES_MODULE) as any;

    const active = await service.isTelegramActive();
    if (!active) return;

    const config = await service.getTelegramConfig();
    if (!config.auto_send) return;
    if (!config.channel_id) return;

    if (config.schedule && config.schedule.enabled) {
      const now = new Date();
      const hhmm = tehranHHMM(now);
      const times: string[] = Array.isArray(config.schedule.times)
        ? config.schedule.times
        : [];
      if (!times.includes(hhmm)) return;

      const dayKey = now.toISOString().slice(0, 10);
      const runKey = `${dayKey}.${hhmm}`;
      if (lastScheduledRuns.has(runKey)) return;

      // جلوگیری از رشد بی‌رویه‌ی Set (حداکثر ۵۰ ورودی)
      if (lastScheduledRuns.size > 50) lastScheduledRuns.clear();
      lastScheduledRuns.add(runKey);

      await service.logTelegram(
        "info",
        "schedule_dispatched",
        `ارسال زمان‌بندی‌شده در ساعت ${hhmm} اجرا شد`,
        { times }
      );
    }

    const result = await service.dispatchDue(
      container.resolve(ContainerRegistrationKeys.QUERY),
      { limit: 5 }
    );
    if (result.dispatched > 0 || result.failed > 0) {
      console.log(
        `[telegram-dispatch] dispatched=${result.dispatched} failed=${result.failed}`
      );
    }
  } catch (err: any) {
    console.error("[telegram-dispatch] error:", err?.message);
  }
}

export const config = {
  name: "telegram-dispatch",
  schedule: "* * * * *", // هر دقیقه (گاردهای داخل خود تابع تصمیم می‌گیرند)
};