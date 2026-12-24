import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Trash2, ChevronRight, ChevronLeft } from 'lucide-react';
import {
  telegramApi,
  type TelegramLogItem,
} from '@/lib/telegram-api';
import { StatusBadge } from './StatusBadge';
import { cn } from '@/lib/utils';
import { toPersianDigits, formatRelativeTime } from '@/lib/format';

const PAGE_SIZE = 20;

interface LogsTabProps {
  notify: (message: string, type?: 'success' | 'error') => void;
}

const PERIOD_LABEL: Record<string, string> = {
  '7': '۷ روز',
  '30': '۳۰ روز',
  '90': '۹۰ روز',
  'all': 'همهٔ لاگ‌ها',
};

export function LogsTab({ notify }: LogsTabProps) {
  const [items, setItems] = useState<TelegramLogItem[]>([]);
  const [count, setCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [eventType, setEventType] = useState('all');
  const [period, setPeriod] = useState('30'); // 7 | 30 | 90 | all
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await telegramApi.getLogs({
        limit: PAGE_SIZE,
        offset,
        eventType: eventType as any,
      });
      setItems(data.items || []);
      setCount(data.count || 0);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت لاگ‌ها');
    } finally {
      setLoading(false);
    }
  }, [offset, eventType]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  // قدیمی‌ترین لاگ از صفحات در حال نمایش (برای پیام deleted=0)
  const oldestLabel = useMemo(() => {
    const ts = items.map((l) => new Date(l.created_at).getTime()).filter((t) => !Number.isNaN(t));
    if (ts.length === 0) return null;
    return formatRelativeTime(new Date(Math.min(...ts)).toISOString());
  }, [items]);

  const refetchTop = useCallback(async () => {
    try {
      const data = await telegramApi.getLogs({ limit: PAGE_SIZE, offset: 0, eventType: eventType as any });
      setItems(data.items || []);
      setCount(data.count || 0);
    } catch { /* ignore */ }
  }, [eventType]);

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    const mode = period === 'all' ? 'all' : 'older_than';
    const days = period === 'all' ? undefined : Number(period);
    try {
      const res = await telegramApi.deleteLogs({ mode, days, event_type: undefined });
      setConfirmPurge(false);
      if (res.deleted > 0) {
        notify(`${toPersianDigits(res.deleted)} لاگ حذف شد`);
      } else {
        notify(
          oldestLabel
            ? `هیچ لاگی برای حذف پیدا نشد — قدیمی‌ترین لاگ: ${oldestLabel}`
            : 'هیچ لاگی برای حذف پیدا نشد'
        );
      }
      setOffset(0);
      await refetchTop();
    } catch (err: any) {
      notify(err?.message || 'خطا در حذف لاگ‌ها', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-between">
          <p className="text-sm text-slate-600">
            مجموع: <b className="text-slate-800">{toPersianDigits(count)}</b> لاگ
            {oldestLabel ? (
              <span className="text-slate-400"> | قدیمی‌ترین: {oldestLabel}</span>
            ) : null}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={eventType}
              onChange={(e) => { setEventType(e.target.value); setOffset(0); }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200"
            >
              <option value="all">همه رویدادها</option>
              <option value="success">موفق</option>
              <option value="error">خطا</option>
              <option value="info">اطلاع</option>
            </select>
            <select
              value={period}
              onChange={(e) => { setPeriod(e.target.value); setConfirmPurge(false); }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200"
            >
              <option value="7">قدیمی‌تر از ۷ روز</option>
              <option value="30">قدیمی‌تر از ۳۰ روز</option>
              <option value="90">قدیمی‌تر از ۹۰ روز</option>
              <option value="all">همهٔ لاگ‌ها</option>
            </select>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
              بروزرسانی
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmPurge(true)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-red-200 text-sm text-red-600 hover:bg-red-50 transition-colors disabled:opacity-60"
            >
              <Trash2 className={cn('w-4 h-4', deleting && 'animate-pulse')} />
              {deleting ? 'در حال حذف…' : `حذف (${PERIOD_LABEL[period]})`}
            </button>
          </div>
        </div>
{confirmPurge && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setConfirmPurge(false)}>
            <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-base font-bold text-slate-800">حذف لاگ‌ها</h3>
              {period === 'all' ? (
                <>
                  <p className="text-sm text-slate-600">
                    <b className="text-red-600">همهٔ {toPersianDigits(count)} لاگ</b> به‌صورت دائمی حذف خواهند شد. این عمل قابل بازگشت نیست.
                  </p>
                  <p className="text-xs text-slate-400">برای ادامه، تأیید کنید.</p>
                </>
              ) : (
                <p className="text-sm text-slate-600">
                  لاگ‌های قدیمی‌تر از {PERIOD_LABEL[period]} به‌صورت دائمی حذف خواهند شد.
                </p>
              )}
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setConfirmPurge(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">انصراف</button>
                <button type="button" onClick={handleDelete} disabled={deleting}
                  className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm disabled:opacity-60">
                  {deleting ? 'در حال حذف…' : 'حذف دائمی'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
<div className="bg-white rounded-2xl card-shadow border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs">
                <th className="px-4 py-3 text-right font-medium">نوع</th>
                <th className="px-4 py-3 text-right font-medium">رویداد</th>
                <th className="px-4 py-3 text-right font-medium">پیام</th>
                <th className="px-4 py-3 text-right font-medium hidden md:table-cell">زمان</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                    در حال بارگذاری…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                    لاگی ثبت نشده است
                  </td>
                </tr>
              ) : (
                items.map((log) => (
                  <tr key={log.id} className="border-t border-slate-50 hover:bg-slate-50/50">
                    <td className="px-4 py-2.5">
                      <StatusBadge status={log.event_type} label={log.event_type} />
                    </td>
                    <td className="px-4 py-2.5">
                      <span dir="ltr" className="font-mono text-xs text-slate-500">
                        {log.event_name || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 max-w-[360px]">
                      <span className="block truncate" title={log.message || ''}>
                        {log.message || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 hidden md:table-cell text-xs text-slate-500">
                      {formatRelativeTime(log.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 text-xs text-slate-500">
          <span>
            {toPersianDigits(count)} رکورد | صفحهٔ {toPersianDigits(currentPage)} از{' '}
            {toPersianDigits(totalPages)}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setOffset((currentPage - 2) * PAGE_SIZE)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              قبلی
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setOffset(currentPage * PAGE_SIZE)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 transition-colors"
            >
              بعدی
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
