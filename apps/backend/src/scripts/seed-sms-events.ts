/**
 * G50 — Seed ایدمپوتنت رجیستری ۱۰ رویداد پیامک در `.local-storage/sms-settings.json`.
 * اجرا: از پوشهٔ apps/backend
 *   npx medusa exec ./src/scripts/seed-sms-events.ts
 * نوشتن تنظیمات atomic است (temp + rename).
 */
import { ensureEventsSeeded } from "../lib/sms/events";
import { getSmsSettingsPath, loadSmsSettings, saveSmsSettingsAtomic } from "../lib/sms/settings";

export default async function seedSmsEvents(): Promise<void> {
  const loaded = loadSmsSettings();
  if (!loaded) {
    console.log("[G50-SEED] NO_SETTINGS: فایل تنظیمات پیامک یافت نشد.");
    return;
  }
  const { settings, changed } = ensureEventsSeeded(loaded);
  if (changed) {
    saveSmsSettingsAtomic(settings);
  }
  const events = Object.keys(settings.events || {});
  console.log(
    "[G50-SEED]",
    JSON.stringify({ path: getSmsSettingsPath(), changed, count: events.length, events }, null, 2)
  );
}
