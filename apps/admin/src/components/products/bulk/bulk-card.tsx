/**
 * G61-S4a — 360px card view (read-only summary + per-card actions). Editing
 * happens in the table view; cards show the dirty state and quick actions.
 */
import React from 'react';
import { Pencil, Images } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatToman } from '@/lib/format';
import { toJalaliDisplay } from '@/lib/jalali';
import {
  effectiveCost,
  FA_PRICING_MODE,
  FA_STATUS,
  lockInfo,
  type BulkPatch,
  type BulkProductView,
} from '@/lib/bulk-table';
import { MANUAL_PRICE_NOTE } from './bulk-cells';

export interface BulkCardProps {
  row: BulkProductView;
  patch: BulkPatch | undefined;
  onUndo: (productId: string) => void;
  onEdit: (productId: string) => void;
}

function CardRow({ label, children, numeric }: { label: string; children: React.ReactNode; numeric?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-2 px-3 py-1.5">
      <span className="mt-0.5 text-[10px] font-bold text-slate-400">{label}</span>
      <span className={cn('min-w-0 flex-1 text-[11px] leading-5 text-slate-700', numeric ? 'tabular-nums text-right' : 'text-left')}>
        {children}
      </span>
    </div>
  );
}

export const BulkCard = React.memo(function BulkCard({ row, patch, onUndo, onEdit }: BulkCardProps) {
  const locked = lockInfo(row);
  const cost = effectiveCost(row);
  const mode = String(patch?.pricing_mode ?? cost?.pricing_mode ?? 'auto');
  const computed = row.variants[0]?.computed;
  const dirty = Boolean(patch && Object.keys(patch).length > 0);
  const starts = row.variants[0]?.stored?.starts_at ?? row.variants[0]?.live?.sale_starts_at ?? null;
  const ends = row.variants[0]?.stored?.ends_at ?? row.variants[0]?.live?.sale_ends_at ?? null;

  return (
    <div
      className={cn(
        'w-full sm:w-[360px] shrink-0 overflow-hidden rounded-2xl border bg-white shadow-sm transition-shadow hover:shadow-md',
        dirty ? 'border-amber-300' : 'border-slate-200'
      )}
    >
      <div className="flex items-center gap-3 border-b border-slate-100 p-3">
        <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-lg bg-slate-100">
          {row.thumbnail ? (
            <img src={row.thumbnail} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Images className="h-4 w-4 text-slate-300" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-800">{row.title || '—'}</p>
          <p className="truncate text-[10px] text-slate-400" dir="ltr">{row.handle}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
            {FA_STATUS[row.status ?? ''] ?? row.status}
          </span>
          {locked.locked && (
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[9px] font-bold text-slate-500">
              🔒 {locked.reason}
            </span>
          )}
        </div>
      </div>

      <div className="py-1">
        <CardRow label="نحوه قیمت">
          <span className="inline-flex items-center gap-1">
            <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600">
              {FA_PRICING_MODE[mode] ?? mode}
            </span>
            {!cost && (
              <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold text-indigo-600">جدید</span>
            )}
          </span>
        </CardRow>
        <CardRow label="قیمت خرید" numeric>{cost?.supplier_cost_toman != null ? formatToman(cost.supplier_cost_toman) : '—'}</CardRow>
        <CardRow label="سود" numeric>
          {cost?.profit_mode === 'fixed'
            ? cost.profit_fixed_toman != null
              ? formatToman(cost.profit_fixed_toman)
              : '—'
            : cost?.profit_percent != null
              ? `${cost.profit_percent}٪`
              : '—'}
        </CardRow>
        <CardRow label="قیمت لیست" numeric>
          {mode === 'manual' ? (
            <span className="text-[10px] text-slate-400">{MANUAL_PRICE_NOTE}</span>
          ) : computed?.listToman != null ? (
            formatToman(computed.listToman)
          ) : (
            '—'
          )}
        </CardRow>
        <CardRow label="قیمت ویژه" numeric>
          {mode === 'manual' ? (
            <span className="text-[10px] text-slate-400">{MANUAL_PRICE_NOTE}</span>
          ) : computed?.specialToman != null ? (
            formatToman(computed.specialToman)
          ) : (
            '—'
          )}
        </CardRow>
        <CardRow label="پنجرهٔ تخفیف">
          {starts || ends ? (
            <span dir="rtl">
              {starts ? toJalaliDisplay(starts) : '—'} تا {ends ? toJalaliDisplay(ends) : '—'}
            </span>
          ) : (
            '—'
          )}
        </CardRow>
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
        {dirty ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
            ویرایش‌شده؛ ذخیره نشده
          </span>
        ) : (
          <span className="text-[10px] text-slate-300">بدون تغییر</span>
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onEdit(row.id)}
            title="ویرایش کامل محصول"
            className="rounded-lg bg-white p-1.5 text-slate-500 ring-1 ring-slate-200 transition-colors hover:text-indigo-600 hover:ring-indigo-200"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUndo(row.id)}
            disabled={!dirty}
            title="بازگردانی تغییرات این ردیف"
            className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200 transition-colors enabled:hover:text-rose-600 enabled:hover:ring-rose-200 disabled:opacity-30"
          >
            بازگردانی
          </button>
        </div>
      </div>
    </div>
  );
});
