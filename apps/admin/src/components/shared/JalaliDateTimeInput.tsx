import { useMemo } from "react";
import { JalaliDateInput } from "./JalaliDateInput";
import { toJalaliDisplay } from "@/lib/jalali";

/**
 * JalaliDateTimeInput — Jalali (Persian/Shamsi) date + time picker.
 *
 * External value is a plain Gregorian ISO datetime string (e.g.
 * "2026-09-12T13:06:00.000Z"). ALL display/input is Jalali with Persian
 * digits; the stored value stays a real timestamp the countdown relies on.
 *
 * Composed from the existing shared JalaliDateInput (proven calendar, portal,
 * keyboard support) + two styled hour/minute <select> pickers.
 */
export interface JalaliDateTimeInputProps {
  value?: string | null;
  onChange?: (iso: string | undefined) => void;
  /** Prefer dates at-or-after this Gregorian date (YYYY-MM-DD). */
  minDate?: string;
  label?: string;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function faDigits(s: string | number): string {
  return String(s).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

export function JalaliDateTimeInput({ value, onChange, minDate, label }: JalaliDateTimeInputProps) {
  const parsed = useMemo(() => {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d; // local-components view: selectors read local time
  }, [value]);

  const isoDate = parsed
    ? `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`
    : undefined;
  const hour = parsed ? parsed.getHours() : 12;
  const minute = parsed ? parsed.getMinutes() : 0;

  const combine = (dateIso: string | undefined, hh: number, mm: number): string | undefined => {
    if (!dateIso) return undefined;
    const [y, m, d] = dateIso.split("-").map(Number);
    if (!y || !m || !d) return undefined;
    return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
  };

  const jalaliSummary = useMemo(() => {
    if (!parsed) return "";
    const jDate = toJalaliDisplay(parsed, "short");
    const timeStr = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(parsed);
    return `${jDate} - ${timeStr}`;
  }, [parsed]);

  return (
    <div className="space-y-2">
      {label && <label className="block text-xs font-medium text-slate-600">{label}</label>}
      <div className="rounded-xl border border-slate-200 bg-white p-3 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
        <div className="flex flex-wrap items-center gap-3">
          {/* Jalali date */}
          <div className="min-w-[220px] flex-1">
            <JalaliDateInput
              value={isoDate}
              onChange={(iso) => onChange?.(combine(iso, hour, minute))}
              minDate={minDate}
              placeholder="تاریخ را انتخاب کنید"
              hideSummary
            />
          </div>

          {/* Time selects (Persian digits) */}
          <div className="flex items-center gap-1.5" dir="rtl">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400">ساعت</span>
              <select
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                value={hour}
                onChange={(e) => onChange?.(combine(isoDate, Number(e.target.value), minute))}
                aria-label="ساعت"
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {faDigits(pad2(h))}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-slate-300 font-bold pt-3.5">:</span>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400">دقیقه</span>
              <select
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                value={minute}
                onChange={(e) => onChange?.(combine(isoDate, hour, Number(e.target.value)))}
                aria-label="دقیقه"
              >
                {MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {faDigits(pad2(m))}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <p className="mt-1.5 text-xs font-semibold text-slate-700">
          شمسی: <span className="font-normal text-slate-600">{jalaliSummary || "تعیین‌نشده"}</span>
        </p>
        <p className="text-[10px] text-slate-400">بعد از این زمان، بخش در سایت مخفی می‌شود.</p>
      </div>
    </div>
  );
}