import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';

/**
 * G59-B2 — small local money input for the «محاسبه قیمت» tab ONLY.
 *
 * Rules (deliberately narrow; do NOT reuse for existing form inputs):
 *   • integer TOMAN only — every non-digit is stripped (so no negatives,
 *     no decimals, no scientific notation);
 *   • Latin digits + thousands separators while typing (`dir="ltr"`);
 *   • G60-C 2b — the duplicate formatted value under the input was removed: the
 *     unit now appears exactly ONCE, as the input suffix;
 *   • the value handed to the caller is `number | null` (null = empty).
 */

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Convert user-typed Persian/Arabic digits to Latin; drop everything else but digits. */
function toLatinDigits(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const fa = FA_DIGITS.indexOf(ch);
    if (fa > -1) {
      out += String(fa);
      continue;
    }
    const ar = AR_DIGITS.indexOf(ch);
    if (ar > -1) {
      out += String(ar);
      continue;
    }
    if (ch >= '0' && ch <= '9') out += ch;
  }
  return out;
}

function groupDigits(digits: string): string {
  if (!digits) return '';
  return Number(digits).toLocaleString('en-US');
}

export interface MoneyInputProps {
  value: number | null;
  onChange: (value: number | null) => void;
  onBlur?: () => void;
  label?: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** default «تومان» */
  suffix?: string;
  id?: string;
  /** G60-C 2b.1 — tooltip explanation (title + aria-describedby), NOT a visible paragraph. */
  tooltip?: string;
}

export function MoneyInput({
  value,
  onChange,
  onBlur,
  label,
  hint,
  error,
  placeholder = 'مثلاً 60000',
  disabled = false,
  className,
  suffix = 'تومان',
  id,
  tooltip,
}: MoneyInputProps) {
  const [text, setText] = useState<string>(value === null ? '' : groupDigits(String(value)));

  // Keep in sync when the parent resets the value (e.g. after a GET/apply).
  useEffect(() => {
    const currentDigits = toLatinDigits(text);
    const currentNum = currentDigits === '' ? null : Number(currentDigits);
    if (currentNum === value) return;
    setText(value === null || value === undefined ? '' : groupDigits(String(value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleChange = (raw: string) => {
    const nextDigits = toLatinDigits(raw);
    // integer toman, no overflow beyond Number.MAX_SAFE_INTEGER
    const capped = nextDigits.slice(0, 16);
    setText(capped === '' ? '' : groupDigits(capped));
    onChange(capped === '' ? null : Number(capped));
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      <div
        className={cn(
          'flex items-center gap-2 rounded-xl border bg-white px-3 py-2.5 transition-colors',
          error ? 'border-rose-300' : 'border-slate-200 focus-within:border-indigo-400'
        )}
      >
        <input
          id={id}
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={text}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={onBlur}
          onWheel={(e) => (e.target as HTMLInputElement).blur()}
          className={cn(
            'flex-1 min-w-0 bg-transparent text-left font-mono tabular-nums text-sm outline-none',
            'placeholder:font-sans placeholder:text-slate-300',
            disabled && 'opacity-60'
          )}
          aria-invalid={error ? true : undefined}
          title={tooltip}
          aria-describedby={tooltip ? `${id}-tooltip` : hint ? `${id}-hint` : undefined}
        />
        <span className="text-xs text-slate-400 shrink-0">{suffix}</span>
      </div>
      {tooltip && id && (
        <span id={`${id}-tooltip`} className="sr-only">{tooltip}</span>
      )}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-slate-400">
          {hint}
        </p>
      )}
      {error && <p className="text-xs text-rose-500">{error}</p>}
    </div>
  );
}

export default MoneyInput;
