"use client"

import { useEffect, useState } from "react"
import { formatToman, parseToman } from "@lib/util/format-toman"
import { PriceRange, priceRangeAria } from "@modules/store/components/price-range"

/** یک منبع state (min/max) که اسلایدر و باکس‌های عددی از آن تغذیه می‌شوند.
 *  URL تنها منبع «کامیت‌شده» است؛ حین drag فقط state محلی تکان می‌خورد و
 *  تنها روی رها کردن (pointerup/keyup/blur) onCommit صدا زده می‌شود تا از
 *  navigation پیوسته/کند جلوگیری شود. */
type Props = {
  urlMin: string // "" وقتی بازه باز باشد
  urlMax: string
  facetMin: number
  facetMax: number
  onCommit: (min: string, max: string) => void // "" یعنی آن باند آزاد است
}

// Quick presets: hardcoded bounds (ثابت بین همهٔ دسته‌ها برای UI پایدار). min/max فقط آن‌ها که
// null نیستند در URL ست می‌شوند؛ از مسیر clamp/displayPrice موجود می‌گذرند.
const PRICE_PRESETS = [
  { label: "زیر ۱۰", min: null, max: 10_000_000 },
  { label: "۱۰–۳۰", min: 10_000_000, max: 30_000_000 },
  { label: "۳۰–۶۰", min: 30_000_000, max: 60_000_000 },
  { label: "بالای ۶۰", min: 60_000_000, max: null },
] as const

/** باکس عددی قیمت با یک منبع state. نمایش فرمت‌شده (٬)؛ هنگام فوکوس متن خام برای تایپ راحت.
 *  dir=ltr + text-right تا عدد کامل (حتی صدها میلیون) دیده شود و overflow نشود. */
function MoneyBox({
  value,
  ariaLabel,
  onDraft,
  onCommit,
}: {
  value: number
  ariaLabel: string
  onDraft: (n: number) => void
  onCommit: () => void
}) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState("")
  return (
    <div className="relative w-full min-w-0">
      <input
        type="text"
        inputMode="numeric"
        dir="ltr"
        autoComplete="off"
        value={focused ? draft : formatToman(value)}
        onFocus={() => {
          setFocused(true)
          setDraft(String(value))
        }}
        onChange={(e) => {
          setDraft(e.target.value)
          const n = parseToman(e.target.value)
          if (Number.isFinite(n)) onDraft(n)
        }}
        onBlur={() => {
          setFocused(false)
          onCommit()
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        aria-label={ariaLabel}
        className="w-full bg-transparent pl-9 text-right text-sm tabular-nums focus:outline-none"
      />
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">
        تومان
      </span>
    </div>
  )
}

export default function PriceFilter({ urlMin, urlMax, facetMin, facetMax, onCommit }: Props) {
  const denom = Math.max(facetMax - facetMin, 1)
  const clampMin = (v: number) => Math.min(Math.max(v, facetMin), facetMax)
  const clampMax = (v: number) => Math.min(Math.max(v, facetMin), facetMax)

  const [min, setMin] = useState(() => clampMin(urlMin ? parseInt(urlMin, 10) || facetMin : facetMin))
  const [max, setMax] = useState(() => clampMax(urlMax ? parseInt(urlMax, 10) || facetMax : facetMax))

  // sync از URL وقتی از بیرون (چیپ/پری‌ست) عوض شد
  useEffect(() => {
    const m = clampMin(urlMin ? parseInt(urlMin, 10) || facetMin : facetMin)
    const x = clampMax(urlMax ? parseInt(urlMax, 10) || facetMax : facetMax)
    setMin(m)
    setMax(x)
  }, [urlMin, urlMax, facetMin, facetMax]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── drag / تایپ ──
  const dragMin = (v: number) => setMin(Math.min(clampMin(v), max)) // min نمی‌تواند از max بیشتر شود
  const dragMax = (v: number) => setMax(Math.max(clampMax(v), min)) // max نمی‌تواند پایین‌تر از min برود
  const boxMin = (v: number) => setMin(Number.isFinite(v) ? v : facetMin)
  const boxMax = (v: number) => setMax(Number.isFinite(v) ? v : facetMax)

  const commitMin = () =>
    onCommit(min === facetMin ? "" : String(Math.min(min, max)), String(max === facetMax ? "" : Math.max(min, max)))
  const commitMax = () =>
    onCommit(String(min === facetMin ? "" : Math.min(min, max)), max === facetMax ? "" : String(Math.max(min, max)))

  const pctMin = ((min - facetMin) / denom) * 100
  const pctMax = ((max - facetMin) / denom) * 100

  // تریک z-index: وقتی thumb ها روی هم می‌افتند، آن thumb بالاست که با کشیدنش بازه باز می‌شود
  // تا هر دو جداگانه قابل کشیدن باشند:
  //  - مرز بالا (min===max===facetMax): فقط min می‌تواند پایین بیاید → min رویی
  //  - مرز پایین (min===max===facetMin): فقط max می‌تواند بالا برود → max رویی
  //  - وسط بازه: min رویی (دلبخواه)
  const equal = min === max
  const minOnTop = !equal || min !== facetMin
  const minZ = minOnTop ? 4 : 2
  const maxZ = minOnTop ? 2 : 4
return (
    <div>
      {/* نوار: پس‌زمینه + بازه نارنجی */}
      <div dir="rtl" className="relative h-6 select-none">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-slate-200" />
        <div
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-orange-500 transition-all duration-150 motion-reduce:transition-none"
          style={{ right: `${pctMin}%`, left: `${100 - pctMax}%` }}
        />
        <div className="price-group" style={{ zIndex: minZ }}>
          <input
            type="range"
            dir="rtl"
            aria-label="حداقل قیمت"
            min={facetMin}
            max={facetMax}
            step={1000}
            value={min}
            onChange={(e) => dragMin(Number(e.target.value))}
            onPointerUp={commitMin}
            onKeyUp={commitMin}
            className="dual-range"
          />
          <span className="price-tooltip" style={{ right: `${pctMin}%` }}>
            {formatToman(min)}
          </span>
        </div>
        <div className="price-group" style={{ zIndex: maxZ }}>
          <input
            type="range"
            dir="rtl"
            aria-label="حداکثر قیمت"
            min={facetMin}
            max={facetMax}
            step={1000}
            value={max}
            onChange={(e) => dragMax(Number(e.target.value))}
            onPointerUp={commitMax}
            onKeyUp={commitMax}
            className="dual-range"
          />
          <span className="price-tooltip" style={{ right: `${pctMax}%` }}>
            {formatToman(max)}
          </span>
        </div>
      </div>

      {/* باکس‌های عددی — متصل به همان min/max (تمام‌عرض تا عدد ۹ رقمی + «تومان» جا شود) */}
      <div className="mt-3 grid grid-cols-1 gap-2">
        <label className="flex min-w-0 items-center gap-1 rounded-lg border border-slate-200 px-2 py-1">
          <span className="shrink-0 text-xs text-slate-400">از</span>
          <MoneyBox value={min} ariaLabel="حداقل قیمت" onDraft={boxMin} onCommit={commitMin} />
        </label>
        <label className="flex min-w-0 items-center gap-1 rounded-lg border border-slate-200 px-2 py-1">
          <span className="shrink-0 text-xs text-slate-400">تا</span>
          <MoneyBox value={max} ariaLabel="حداکثر قیمت" onDraft={boxMax} onCommit={commitMax} />
        </label>
      </div>

      <p className="mt-2 text-center text-[11px] text-slate-400">
        بازهٔ موجود: <PriceRange min={facetMin} max={facetMax} />
      </p>

      {/* ── Quick presets (C1.6b) — از همان مسیر onCommit/displayPrice؛ disabled نه حذف ── */}
      <div role="group" aria-label="بازه‌های پیشنهادی (میلیون تومان)" className="mt-3 flex flex-wrap gap-1.5">
        {PRICE_PRESETS.map((p) => {
          const active =
            (p.min == null ? urlMin === "" : urlMin === String(p.min)) &&
            (p.max == null ? urlMax === "" : urlMax === String(p.max))
          const enabled = (p.min ?? 0) <= facetMax && (p.max ?? Infinity) >= facetMin
          return (
            <button
              key={p.label}
              type="button"
              aria-label={priceRangeAria(p.min ?? null, p.max ?? null)}
              aria-pressed={active}
              disabled={!enabled}
              aria-disabled={!enabled}
              title={!enabled ? "در این دسته محصولی در این بازه نیست" : undefined}
              onClick={() =>
                active
                  ? onCommit("", "")
                  : onCommit(p.min == null ? "" : String(p.min), p.max == null ? "" : String(p.max))
              }
              className={
                "h-7 rounded-full border px-3 text-[11px] font-medium transition-colors duration-150 motion-reduce:transition-none " +
                (active
                  ? "border-primary-500 bg-primary-50 text-primary-700"
                  : enabled
                    ? "border-slate-200 bg-white text-slate-600 hover:border-primary-500 hover:text-primary-700"
                    : "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-40")
              }
            >
              {p.label}
            </button>
          )
        })}
      </div>

      <style>{`
        .dual-range {
          -webkit-appearance: none;
          appearance: none;
          position: absolute;
          left: 0;
          right: 0;
          top: 50%;
          transform: translateY(-50%);
          width: 100%;
          height: 4px;
          margin: 0;
          background: transparent;
          pointer-events: none;
        }
        .price-group {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .price-tooltip {
          position: absolute;
          top: 0;
          transform: translate(50%, -130%);
          pointer-events: none;
          opacity: 0;
          white-space: nowrap;
          background: #0f172a;
          color: #fff;
          font-size: 11px;
          line-height: 1;
          padding: 5px 7px;
          border-radius: 6px;
          box-shadow: 0 1px 2px rgba(0,0,0,.18);
          transition: opacity 120ms ease;
        }
        .price-group .dual-range:active + .price-tooltip,
        .price-group .dual-range:focus-visible + .price-tooltip {
          opacity: 1;
        }
        .dual-range::-webkit-slider-runnable-track {
          height: 4px;
          background: transparent;
        }
        .dual-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          pointer-events: auto;
          margin-top: -6px;
          height: 16px;
          width: 16px;
          border-radius: 9999px;
          background: #f97316;
          border: 2px solid #fff;
          box-shadow: 0 1px 3px rgba(0,0,0,.25);
          transition: background-color 150ms ease;
        }
        .dual-range:active::-webkit-slider-thumb { background: #ea580c; }
        .dual-range::-moz-range-track {
          height: 4px;
          background: transparent;
        }
        .dual-range::-moz-range-thumb {
          pointer-events: auto;
          height: 16px;
          width: 16px;
          border-radius: 9999px;
          background: #f97316;
          border: 2px solid #fff;
          box-shadow: 0 1px 3px rgba(0,0,0,.25);
          transition: background-color 150ms ease;
        }
        .dual-range:active::-moz-range-thumb { background: #ea580c; }
        @media (prefers-reduced-motion: reduce) {
          .dual-range::-webkit-slider-thumb { transition: none; }
          .dual-range::-moz-range-thumb { transition: none; }
          .price-tooltip { transition: none; }
        }
      `}</style>
    </div>
  )
}