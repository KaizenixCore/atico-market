import { CalendarClock, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * S4 — ویرایشگر ساعات کاری چت (۷ ردیف شنبه تا جمعه).
 *
 * - مقدار null ⇐ «بدون محدودیت ساعت (همیشه باز)» + دکمهٔ «تعریف ساعت کاری»
 *   که پیش‌فرض 09:00-21:00 برای هر ۷ روز (enabled) می‌سازد.
 * - هر ردیف: سوییچ enabled + دو ورودی ساعت from/to (فرمت HH:mm).
 * - دکمهٔ «کپی ساعت شنبه برای همه»: from/to شنبه را روی بقیهٔ روزها می‌گذارد
 *   (enabled هر روز حفظ می‌شود؛ روزهای بدون ردیف enabled=true می‌شوند).
 * - خطای اعتبارسنجی بر اساس path «business_hours.<day>» کنار همان روز
 *   نمایش داده می‌شود (errorByDay).
 * - RTL و ریسپانسیو.
 */

export type WeekDayKey =
  | 'saturday'
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday';

export type DaySlot = { enabled: boolean; from: string; to: string };
export type BusinessHours = Partial<Record<WeekDayKey, DaySlot>>;

export const WEEK_DAYS: { key: WeekDayKey; label: string }[] = [
  { key: 'saturday', label: 'شنبه' },
  { key: 'sunday', label: 'یکشنبه' },
  { key: 'monday', label: 'دوشنبه' },
  { key: 'tuesday', label: 'سه‌شنبه' },
  { key: 'wednesday', label: 'چهارشنبه' },
  { key: 'thursday', label: 'پنجشنبه' },
  { key: 'friday', label: 'جمعه' },
];

/** پیش‌فرض ساخته‌شده توسط دکمهٔ «تعریف ساعت کاری». */
export function defaultBusinessHours(): BusinessHours {
  return Object.fromEntries(
    WEEK_DAYS.map((d) => [d.key, { enabled: true, from: '09:00', to: '21:00' }])
  ) as BusinessHours;
}

interface Props {
  value: BusinessHours | null;
  onChange: (next: BusinessHours | null) => void;
  /** خطاهای روزها: کلید day خام یا `business_hours.<day>` */
  errorByDay: Record<string, string>;
  disabled?: boolean;
}

export function BusinessHoursEditor({ value, onChange, errorByDay, disabled }: Props) {
  const errorFor = (day: WeekDayKey): string | undefined =>
    errorByDay[day] ?? errorByDay[`business_hours.${day}`];

  const setSlot = (day: WeekDayKey, patch: Partial<DaySlot>) => {
    const current: BusinessHours = { ...(value ?? {}) };
    const prev: DaySlot = current[day] ?? { enabled: false, from: '09:00', to: '21:00' };
    current[day] = { ...prev, ...patch };
    onChange(current);
  };

  const copySaturdayToAll = () => {
    const sat = value?.saturday;
    if (!sat) return;
    const next: BusinessHours = {};
    for (const d of WEEK_DAYS) {
      const prev = value?.[d.key];
      next[d.key] = {
        enabled: prev ? prev.enabled : true,
        from: sat.from,
        to: sat.to,
      };
    }
    onChange(next);
  };

  // ── حالت «تنظیم نشده» ─────────────────────────────────────────────
  if (!value) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 justify-center rounded-xl bg-slate-100 text-slate-600">
              <CalendarClock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[13.5px] font-bold text-slate-800">
                بدون محدودیت ساعت (همیشه باز)
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
                برای محدود کردن چت به ساعات کاری، ساعت شروع و پایان هر روز را تعریف کنید.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChange(defaultBusinessHours())}
            disabled={disabled}
            className="shrink-0 rounded-xl border border-orange-300 bg-orange-50 px-4 py-2 text-[13px] font-bold text-orange-700 transition-colors hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            تعریف ساعت کاری
          </button>
        </div>
      </div>
    );
  }

  // ── حالت ویرایش ───────────────────────────────────────────────────
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-[14px] font-bold text-slate-800">ساعات کاری</h3>
        <button
          type="button"
          onClick={copySaturdayToAll}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
        >
          <Copy className="h-3.5 w-3.5" />
          کپی ساعت شنبه برای همه
        </button>
      </div>

      <ul className="divide-y divide-slate-100">
        {WEEK_DAYS.map((day) => {
          const slot = value[day.key] ?? { enabled: false, from: '09:00', to: '21:00' };
          const error = errorFor(day.key);
          return (
            <li key={day.key} className="py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <label className="flex w-24 shrink-0 items-center gap-2 text-[13px] text-slate-700">
                  <input
                    type="checkbox"
                    checked={slot.enabled}
                    onChange={(e) => setSlot(day.key, { enabled: e.target.checked })}
                    disabled={disabled}
                    className="h-4 w-4 rounded border-slate-300 accent-orange-600"
                  />
                  {day.label}
                </label>

                <input
                  type="time"
                  value={slot.from}
                  onChange={(e) => setSlot(day.key, { from: e.target.value })}
                  disabled={disabled || !slot.enabled}
                  dir="ltr"
                  aria-label={`ساعت شروع ${day.label}`}
                  className={cn(
                    'rounded-lg border bg-white px-2 py-1.5 text-[13px] text-slate-800 disabled:bg-slate-50 disabled:text-slate-400',
                    error ? 'border-red-300' : 'border-slate-200'
                  )}
                />
                <span className="text-[12px] text-slate-400">تا</span>
                <input
                  type="time"
                  value={slot.to}
                  onChange={(e) => setSlot(day.key, { to: e.target.value })}
                  disabled={disabled || !slot.enabled}
                  dir="ltr"
                  aria-label={`ساعت پایان ${day.label}`}
                  className={cn(
                    'rounded-lg border bg-white px-2 py-1.5 text-[13px] text-slate-800 disabled:bg-slate-50 disabled:text-slate-400',
                    error ? 'border-red-300' : 'border-slate-200'
                  )}
                />
                {!slot.enabled && (
                  <span className="text-[12px] text-slate-400">غیرفعال</span>
                )}
              </div>
              {error && (
                <p role="alert" className="mt-1.5 pr-1 text-[12px] font-medium text-red-600">
                  {error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default BusinessHoursEditor;
