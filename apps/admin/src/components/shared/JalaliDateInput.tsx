/**
 * JalaliDateInput — a Jalali (Persian/Shamsi) datepicker component.
 *
 * Replaces the previous react-multi-date-picker wrapper. The installed
 * react-multi-date-picker@4.5.2 build has NO portal implementation (the `portal`
 * prop is silently ignored and the popper renders in normal document flow,
 * inflating page height). This component renders its calendar in a portal to
 * document.body via the shared `Popover`, so opening/closing the calendar never
 * changes document.body.scrollHeight.
 *
 * External value is a plain Gregorian ISO date string (YYYY-MM-DD).
 * All Jalali↔Gregorian conversion is internal, reusing lib/jalali.ts.
 *
 * Behaviour/guarantees:
 *  - value and minDate are parsed as Gregorian YYYY-MM-DD calendar components,
 *    never through a local-timezone Date constructor, and validated before use.
 *  - Weekday positioning uses getUTCDay(); Gregorian output uses
 *    getUTCFullYear/getUTCMonth/getUTCDate (the underlying Date is UTC-midnight).
 *  - Output is the CORRECT Gregorian date (fixes the previous off-by-one where
 *    a selected Jalali day emitted the previous Gregorian day).
 *  - Days before minDate are visible but disabled / non-clickable / dimmed /
 *    marked aria-disabled.
 *  - Keyboard: real <button type="button"> trigger (Enter/Space open natively),
 *    Escape closes and restores focus, arrows navigate days, Enter selects the
 *    focused day. Disabled days are skipped by keyboard navigation.
 *  - Clear control is a button, keyboard-accessible, and does not submit forms.
 *  - Month calculations are memoized.
 *  - Reopening shows the selected Jalali month and highlights the selected day.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "./Popover";
import { jalaliToDate, toJalaliDisplay } from "@/lib/jalali";

export interface JalaliDateInputProps {
  value?: string; // Gregorian ISO date (YYYY-MM-DD)
  onChange?: (isoDate: string | undefined) => void;
  placeholder?: string;
  error?: boolean;
  className?: string;
  disabled?: boolean;
  minDate?: string; // Gregorian ISO date (YYYY-MM-DD)
  label?: string;
  /** Hide the trailing «شمسی: …» summary line (used when a parent shows a combined summary). */
  hideSummary?: boolean;
}

/** Parse a strict YYYY-MM-DD string into {y,m,d} components. Returns null if invalid. */
function parseGregorianIso(s: string | null | undefined): { y: number; m: number; d: number } | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12) return null;
  if (d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

/** Serialise a UTC-midnight Date to a Gregorian YYYY-MM-DD string via UTC components. */
function gregorianIsoFromUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Compare two {y,m,d} calendar-day values in one consistent UTC frame (no timezone mixing). */
function compareDay(a: { y: number; m: number; d: number }, b: { y: number; m: number; d: number }): number {
  const at = Date.UTC(a.y, a.m - 1, a.d);
  const bt = Date.UTC(b.y, b.m - 1, b.d);
  return at - bt;
}

/** Weekday of the first day of a Jalali month, Saturday-first: شنبه=0 ... جمعه=6. */
function leadingBlanks(jYear: number, jMonth: number): number {
  const first = jalaliToDate(jYear, jMonth, 1); // UTC-midnight Date
  // getUTCDay(): 0=Sun..6=Sat → shift so Saturday=0, Sunday=1, ..., Friday=6
  return (first.getUTCDay() + 1) % 7;
}

/** Days in a Jalali month = difference between first-of-current and first-of-next. */
function getJalaliMonthLength(jYear: number, jMonth: number): number {
  const nextYear = jMonth === 12 ? jYear + 1 : jYear;
  const nextMonth = jMonth === 12 ? 1 : jMonth + 1;
  const a = jalaliToDate(jYear, jMonth, 1);
  const b = jalaliToDate(nextYear, nextMonth, 1);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

const WEEKDAY_HEADERS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const PERSIAN_MONTHS = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];

/** Convert a Gregorian YYYY-MM-DD string to its Jalali {y,m,d} components. */
function isoToJalaliParts(gregorianIso: string): { y: number; m: number; d: number } | null {
  const g = parseGregorianIso(gregorianIso);
  if (!g) return null;
  // Build a UTC-midnight Gregorian Date (do NOT pass Gregorian components into
  // jalaliToDate, which expects Jalali args).
  const utc = new Date(Date.UTC(g.y, g.m - 1, g.d));
  const fmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  });
  const parts = fmt
    .format(utc)
    .split("/")
    .map((p) => Number(p.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))));
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  return { y: parts[0], m: parts[1], d: parts[2] };
}

export function JalaliDateInput({
  value,
  onChange,
  placeholder = "انتخاب تاریخ",
  error = false,
  className = "",
  disabled = false,
  minDate,
  label,
  hideSummary = false,
}: JalaliDateInputProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [focusedDay, setFocusedDay] = useState<{ y: number; m: number; d: number } | null>(null);

  // Parse values as Gregorian calendar components — never via a local-timezone Date.
  const selected = useMemo(() => parseGregorianIso(value), [value]);
  const selectedJalali = useMemo(() => (selected ? isoToJalaliParts(value!) : null), [selected, value]);
  // minDate is a Gregorian YYYY-MM-DD string, but calendar cells are Jalali.
  // Convert minDate to Jalali components so the disabled-day comparison is
  // Jalali-vs-Jalali. compareDay treats both operands as UTC(y,m-1,d) uniformly,
  // so comparing two Jalali tuples in that single frame is correct (no mixing).
  const min = useMemo(() => (minDate ? isoToJalaliParts(minDate) : null), [minDate]);
  // "Today" computed once (client-side now), converted to Jalali for the grid.
  const todayJalali = useMemo(() => {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return isoToJalaliParts(iso);
  }, []);

  // View state: which Jalali month is shown. Reopening shows the selected Jalali month.
  const [view, setView] = useState<{ y: number; m: number; d: number } | null>(null);

  useEffect(() => {
    if (!open || view) return;
    if (selectedJalali) {
      setView({ ...selectedJalali });
      return;
    }
    // Default to today's Jalali month (reuse the memoized todayJalali).
    if (todayJalali) setView({ ...todayJalali });
    else setView({ y: 1404, m: 1, d: 1 });
  }, [open, view, selectedJalali]);

  // Close and return focus to the trigger.
  const handleClose = useCallback(() => {
    setOpen(false);
    setFocusedDay(null);
    triggerRef.current?.focus();
  }, []);

  const isDisabledDay = useCallback(
    (day: { y: number; m: number; d: number }): boolean => {
      if (!min) return false;
      return compareDay(day, min) < 0;
    },
    [min]
  );

  // Build the month grid: leading blanks + all days of the visible Jalali month.
  const grid = useMemo(() => {
    if (!view) return { cells: [] as (number | null)[], length: 0, blanks: 0 };
    const blanks = leadingBlanks(view.y, view.m);
    const length = getJalaliMonthLength(view.y, view.m);
    const cells: (number | null)[] = [];
    for (let i = 0; i < blanks; i++) cells.push(null);
    for (let d = 1; d <= length; d++) cells.push(d);
    return { cells, length, blanks };
  }, [view]);

  // Whether a given Jalali day is the currently selected value.
  const isSelectedDay = useCallback(
    (day: { y: number; m: number; d: number }): boolean => {
      return !!selectedJalali && selectedJalali.y === day.y && selectedJalali.m === day.m && selectedJalali.d === day.d;
    },
    [selectedJalali]
  );

  // Whether a given Jalali day is "today" (same year, month, day).
  const isToday = useCallback(
    (day: { y: number; m: number; d: number }): boolean => {
      return (
        !!todayJalali &&
        todayJalali.y === day.y &&
        todayJalali.m === day.m &&
        todayJalali.d === day.d
      );
    },
    [todayJalali]
  );

  // Navigate view months.
  const shiftMonth = useCallback((delta: number) => {
    setView((prev) => {
      if (!prev) return prev;
      const total = prev.y * 12 + (prev.m - 1) + delta;
      const y = Math.floor(total / 12);
      const m = ((total % 12) + 12) % 12 + 1;
      return { y, m, d: 1 };
    });
    setFocusedDay(null);
  }, []);

  // Handle a day cell selection (click or Enter/Space on a button).
  const selectDay = useCallback(
    (day: number) => {
      if (!view) return;
      const candidate = { y: view.y, m: view.m, d: day };
      if (isDisabledDay(candidate)) return;
      const utc = jalaliToDate(view.y, view.m, day); // UTC-midnight
      onChange?.(gregorianIsoFromUtcDate(utc)); // correct Gregorian YYYY-MM-DD
      setFocusedDay(null);
      setOpen(false);
      triggerRef.current?.focus();
    },
    [view, isDisabledDay, onChange]
  );

  const clear = useCallback(() => {
    onChange?.(undefined); // clearing emits undefined
    setFocusedDay(null);
    setOpen(false);
    triggerRef.current?.focus();
  }, [onChange]);

  // Keyboard navigation across the month grid.
  const handleGridKeyDown = useCallback(
    (event: KeyboardEvent<Element>, day: number) => {
      if (!view) return;
      const candidate = { y: view.y, m: view.m, d: day };
      if (isDisabledDay(candidate)) {
        event.preventDefault();
        return;
      }
      // Enter / Space selects the focused day.
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectDay(day);
        return;
      }
      // Arrow keys navigate ±1 / ±7 days (RTL-aware: ArrowLeft/Right invert).
      let delta = 0;
      if (event.key === "ArrowUp") delta = -7;
      else if (event.key === "ArrowDown") delta = 7;
      else if (event.key === "ArrowLeft") delta = 1; // RTL: left = next day
      else if (event.key === "ArrowRight") delta = -1; // RTL: right = previous day
      if (delta === 0) return;
      event.preventDefault();
      // Walk day-by-day, skipping disabled days.
      let cur = day;
      let guard = 0;
      while (guard < 40) {
        guard++;
        cur += delta;
        let ty = view.y, tm = view.m, td = cur;
        const currentLength = getJalaliMonthLength(view.y, view.m);
        if (td < 1) {
          let pm = tm - 1, py = ty;
          if (pm < 1) { pm = 12; py--; }
          td = getJalaliMonthLength(py, pm);
          tm = pm; ty = py;
        } else if (td > currentLength) {
          let nm = tm + 1, ny = ty;
          if (nm > 12) { nm = 1; ny++; }
          td = 1; tm = nm; ty = ny;
        }
        const tCand = { y: ty, m: tm, d: td };
        if (!isDisabledDay(tCand)) {
          setFocusedDay(tCand);
          if (tm !== view.m || ty !== view.y) {
            setView({ y: ty, m: tm, d: 1 });
          }
          return;
        }
      }
    },
    [view, isDisabledDay, selectDay]
  );

  const showClear = Boolean(value) && !disabled;

  const headerLabel = view
    ? `${PERSIAN_MONTHS[view.m - 1]} ${
        toJalaliDisplay(jalaliToDate(view.y, view.m, 1), "short").split("/")[0]
      }`
    : "";

  const displayJalali = selectedJalali
    ? toJalaliDisplay(jalaliToDate(selectedJalali.y, selectedJalali.m, selectedJalali.d), "short")
    : "";

  return (
    <div className="space-y-1">
      {label && (
        <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      )}
      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={label || "انتخاب تاریخ"}
          className={[
            "w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all text-right flex items-center justify-between gap-2",
            error
              ? "border-rose-300 focus:border-rose-400 focus:ring-rose-500/20"
              : "border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20",
            disabled ? "opacity-50 cursor-not-allowed bg-slate-50" : "",
            className,
          ].join(" ")}
        >
          <span className={displayJalali ? "text-slate-800" : "text-slate-400"}>
            {displayJalali || placeholder}
          </span>
          <span aria-hidden="true">📅</span>
        </button>
        {showClear && (
          <button
            type="button"
            onClick={clear}
            aria-label="پاک کردن تاریخ"
            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-colors text-xs"
          >
            ✕
          </button>
        )}
      </div>

      <Popover
        anchorRef={triggerRef}
        open={open && !disabled}
        onClose={handleClose}
        role="dialog"
        label={label ? `انتخاب ${label}` : "انتخاب تاریخ"}
      >
        <div className="p-3 w-64">
          {/* Header: month navigator */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="ماه قبل"
              className="w-7 h-7 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center text-sm"
            >
              ›
            </button>
            <span className="text-sm font-semibold text-slate-800">{headerLabel}</span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="ماه بعد"
              className="w-7 h-7 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center justify-center text-sm"
            >
              ‹
            </button>
          </div>

          {/* Weekday headers (Saturday-first) */}
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAY_HEADERS.map((w, i) => (
              <div key={i} className="text-center text-[10px] font-bold text-slate-400 py-1">
                {w}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-0.5" role="grid" aria-label="تقویم شمسی">
            {grid.cells.map((day, i) => {
              if (day === null) return <div key={`b-${i}`} />;
              const cand = { y: view!.y, m: view!.m, d: day };
              const disabledDay = isDisabledDay(cand);
              const isSelected = isSelectedDay(cand);
              const today = isToday(cand);
              const isFocused =
                focusedDay && focusedDay.y === cand.y && focusedDay.m === cand.m && focusedDay.d === cand.d;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={disabledDay}
                  aria-disabled={disabledDay || undefined}
                  aria-selected={isSelected || undefined}
                  onClick={() => !disabledDay && selectDay(day)}
                  onKeyDown={(e) => handleGridKeyDown(e, day)}
                  className={[
                    "relative aspect-square w-full rounded-lg text-xs font-medium transition-colors",
                    disabledDay
                      ? "text-slate-300 cursor-not-allowed"
                      : isSelected
                      ? "bg-indigo-600 text-white font-bold"
                      : isFocused
                      ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-400"
                      : today
                      ? "bg-rose-50 text-rose-600 font-bold ring-1 ring-rose-400"
                      : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700",
                  ].join(" ")}
                >
                  {day}
                  {/* "today" indicator: visible even when the day is selected */}
                  {today && !disabledDay && (
                    <span
                      aria-hidden="true"
                      className={[
                        "absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-2 rounded-full",
                        isSelected ? "bg-white" : "bg-rose-500",
                      ].join(" ")}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </Popover>

      {displayJalali && !disabled && !hideSummary && (
        <p className="text-xs text-slate-500 mt-0.5">
          <span className="font-medium">شمسی:</span> {displayJalali}
        </p>
      )}
    </div>
  );
}