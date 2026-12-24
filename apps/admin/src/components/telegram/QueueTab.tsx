import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshCw, Send, ExternalLink, ChevronRight, ChevronLeft, Search, CheckSquare, Eye,
} from 'lucide-react';
import { telegramApi } from '@/lib/telegram-api';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';

interface QueueItem {
  id: string;
  title: string;
  thumbnail: string | null;
  sku: string;
  categoryName: string;
  price: number | null;
  status: string;
  channelState: string;
  verifiedAt: string | null;
  revision: number;
  lastPostedAt: string | null;
  messageLink: string | null;
  errorText: string | null;
}

interface QueueTabProps {
  notify: (message: string, type?: 'success' | 'error') => void;
}

const STATUS_LABEL: Record<string, string> = {
  posted: '✅ پست شده',
  not_posted: '⚪ پست نشده',
  failed: '❌ خطا',
  pending: '🕓 در صف',
};

// F13.5 P1.6 — وضعیت کانال (۴ حالت)
const CHANNEL_STATE_LABEL: Record<string, string> = {
  present: '✅ در کانال',
  deleted: '⚠️ حذف‌شده در کانال',
  not_posted: '⚪ پست‌نشده',
  foreign_bot: '🔄 بات بیگانه',
  no_access: '🚫 بدون دسترسی',
  unknown: '❓ نامشخص',
};

export function QueueTab({ notify }: QueueTabProps) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [pageCount, setPageCount] = useState(1);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busyBulk, setBusyBulk] = useState(false);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [verifying, setVerifying] = useState(false);

  // F13.5 P1.6 — بازبینی وضعیت کانال ردیف‌های صفحهٔ جاری
  const handleVerify = useCallback(async () => {
    if (verifying) return;
    const ids = items.map((i) => i.id);
    if (ids.length === 0) return;
    setVerifying(true);
    let found = false;
    try {
      const res = await telegramApi.verifyQueue(ids);
      const map = new Map(res.results.map((r: any) => [r.product_id, r]));
      setItems((prev) => prev.map((it) => {
        const r = map.get(it.id);
        if (!r) return it;
        found = found || r.channel_state === 'deleted';
        return { ...it, channelState: r.channel_state, verifiedAt: r.verified_at || null };
      }));
      notify('بازبینی وضعیت کانال انجام شد');
    } catch (err: any) {
      notify(err?.message || 'خطا در بازبینی وضعیت کانال', 'error');
    } finally {
      setVerifying(false);
    }
  }, [items, verifying, notify]);

  // بازبینی خودکار فقط یک بار هنگام باز شدن تب
  const didAutoVerify = useRef(false);
  useEffect(() => {
    if (items.length > 0 && !didAutoVerify.current) {
      didAutoVerify.current = true;
      handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await telegramApi.getQueueV2({ page, limit, status, q: search, category });
      setItems(data.items || []);
      setCount(data.total || 0);
      setPageCount(data.pageCount || 1);
    } catch (err: any) {
      notify(err?.message || 'خطا در دریافت صف', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, limit, status, search, category, notify]);

  useEffect(() => { load(); }, [load]);

  const summary = useMemo(() => ({
    from: count === 0 ? 0 : (page - 1) * limit + 1,
    to: Math.min((page - 1) * limit + items.length, count),
    total: count,
  }), [count, page, limit, items.length]);

  const goPage = (p: number) => { if (p >= 1 && p <= pageCount) { setPage(p); setSelected(new Set()); } };

  const toggle = (id: string) => {
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const toggleAll = () => {
    setSelected((s) => (s.size === items.length && items.length > 0 ? new Set<string>() : new Set(items.map((i) => i.id))));
  };

  const selectAllFiltered = async () => {
    try {
      const data = await telegramApi.getQueueV2({ page: 1, limit: 500, status, q: search, category });
      setSelected(new Set((data.items || []).map((i) => i.id)));
      notify(`انتخاب ${toPersianDigits(data.total || 0)} محصول مطابق فیلتر`);
    } catch (err: any) {
      notify(err?.message || 'خطا', 'error');
    }
  };

  const handleBulkSend = async () => {
    const ids = [...selected];
    if (ids.length === 0) return;
    setBusyBulk(true);
    setConfirmBulk(false);
    setProgress({ done: 0, total: ids.length });
    try {
      const r = await telegramApi.bulkSendProductIds(ids);
      setProgress(null);
      const ok = r.results.filter((x) => x.status === 'sent' || x.status === 'updated');
      const skip = r.results.filter((x) => x.status === 'skipped');
      const err = r.results.filter((x) => x.status === 'failed');
      notify(`${toPersianDigits(ok.length)} ارسال، ${toPersianDigits(skip.length)} بدون تغییر، ${toPersianDigits(err.length)} خطا`);
      setSelected(new Set());
      load();
    } catch (err: any) {
      setProgress(null);
      notify(err?.message || 'خطا در ارسال گروهی', 'error');
    } finally {
      setBusyBulk(false);
    }
  };

  const handleRowSend = async (id: string) => {
    try {
      await telegramApi.bulkSendProductIds([id]);
      notify('ارسال/بروزرسانی انجام شد');
      load();
    } catch (err: any) {
      notify(err?.message || 'خطا در ارسال', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); setSelected(new Set()); }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
              <option value="all">همه</option>
              <option value="posted">پست شده</option>
              <option value="not_posted">پست نشده</option>
              <option value="failed">خطا</option>
            </select>
            <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
              <option value={20}>۲۰ در صفحه</option>
              <option value={50}>۵۰ در صفحه</option>
              <option value={100}>۱۰۰ در صفحه</option>
            </select>
            <button type="button" onClick={load} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-600 hover:bg-slate-50">
              <RefreshCw className={'w-4 h-4 ' + (loading ? 'animate-spin' : '')} /> بروزرسانی
            </button>
            <button type="button" onClick={handleVerify} disabled={verifying}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-indigo-200 text-sm text-indigo-600 hover:bg-indigo-50 disabled:opacity-60">
              <Eye className={'w-4 h-4 ' + (verifying ? 'animate-pulse' : '')} /> بازبینی وضعیت کانال
            </button>
          </div>
          <div className="flex-1 relative min-w-[220px]">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="جستجو در نام / SKU…" className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 text-sm" />
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm flex-wrap">
          <span className="text-slate-400">نمایش {toPersianDigits(summary.from)} تا {toPersianDigits(summary.to)} از {toPersianDigits(summary.total)}</span>
          {selected.size > 0 && (
            <>
              <button type="button" onClick={selectAllFiltered} className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700">
                <CheckSquare className="w-4 h-4" /> انتخاب همهٔ مطابق فیلتر
              </button>
              <button type="button" onClick={() => setConfirmBulk(true)} disabled={busyBulk}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium disabled:opacity-60">
                <Send className="w-4 h-4" /> ارسال/بروزرسانی {toPersianDigits(selected.size)}
              </button>
            </>
          )}
        </div>
      </div>
      {confirmBulk && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setConfirmBulk(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-slate-800">ارسال/بروزرسانی گروهی</h3>
            <p className="text-sm text-slate-600">تأیید می‌کنید {toPersianDigits(selected.size)} محصول ارسال/بروزرسانی شوند؟</p>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setConfirmBulk(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">انصراف</button>
              <button type="button" onClick={handleBulkSend} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm">تأیید و ارسال</button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl card-shadow border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs">
                <th className="px-3 py-3"><input type="checkbox" checked={items.length > 0 && selected.size === items.length} onChange={toggleAll} /></th>
                <th className="px-2 py-3">تصویر</th>
                <th className="px-3 py-3 text-right">نام محصول</th>
                <th className="px-3 py-3 text-right">SKU</th>
                <th className="px-3 py-3 text-right">دسته</th>
                <th className="px-3 py-3 text-right">قیمت</th>
                <th className="px-3 py-3 text-right">وضعیت</th>
                <th className="px-3 py-3 text-right hidden lg:table-cell">وضعیت کانال</th>
                <th className="px-3 py-3 text-right hidden md:table-cell">آخرین ارسال</th>
                <th className="px-3 py-3 text-right">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} className="border-t border-slate-50">
                  <td className="px-3 py-2.5"><input type="checkbox" checked={selected.has(it.id)} onChange={() => toggle(it.id)} /></td>
                  <td className="px-2 py-2.5">
                    {it.thumbnail ? <img src={it.thumbnail} alt="" className="w-10 h-10 rounded-lg object-cover" /> : <div className="w-10 h-10 rounded-lg bg-slate-100" />}
                  </td>
                  <td className="px-3 py-2.5 max-w-44 truncate">{it.title}</td>
                  <td className="px-3 py-2.5 text-xs font-mono dir-ltr">{it.sku}</td>
                  <td className="px-3 py-2.5 text-xs">{it.categoryName || '—'}</td>
                  <td className="px-3 py-2.5 text-xs">{it.price != null ? toPersianDigits(it.price.toLocaleString('fa-IR')) : '—'}</td>
                  <td className="px-3 py-2.5">
                    <span className={'px-2 py-0.5 rounded-full text-xs ' + (it.status === 'posted' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}>
                      {STATUS_LABEL[it.status] || it.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 hidden lg:table-cell">
                    <span className={'px-2 py-0.5 rounded-full text-xs font-medium ' + (it.channelState === 'present' ? 'bg-emerald-50 text-emerald-700' : it.channelState === 'deleted' ? 'bg-amber-50 text-amber-700' : it.channelState === 'no_access' ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500')}>
                      {CHANNEL_STATE_LABEL[it.channelState] || CHANNEL_STATE_LABEL.unknown}
                    </span>
                    {it.revision > 1 && <span className="mr-1 text-[10px] text-slate-400">v{it.revision}</span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 hidden md:table-cell">{it.lastPostedAt ? new Date(it.lastPostedAt).toLocaleString('fa-IR') : '—'}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => handleRowSend(it.id)} className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100">
                        {it.status === 'posted' ? 'بروزرسانی' : 'ارسال'}
                      </button>
                      {it.messageLink && (
                        <a href={it.messageLink} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-50" title="مشاهده در کانال">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && !loading && (
                <tr><td colSpan={10} className="px-4 py-8 text-center text-slate-400">موردی یافت نشد</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm">
          <div className="flex items-center gap-1">
            <button type="button" disabled={page <= 1} onClick={() => goPage(page - 1)} className="p-1.5 rounded-lg hover:bg-slate-50 disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
            {Array.from({ length: Math.min(pageCount, 5) }, (_, i) => {
              const start = Math.max(1, Math.min(page - 2, pageCount - 4));
              const p = start + i;
              return p >= 1 && p <= pageCount ? (
                <button key={p} type="button" onClick={() => goPage(p)} className={'px-2.5 py-1 rounded-lg ' + (p === page ? 'bg-indigo-600 text-white' : 'hover:bg-slate-50')}>
                  {toPersianDigits(p)}
                </button>
              ) : null;
            })}
            <button type="button" disabled={page >= pageCount} onClick={() => goPage(page + 1)} className="p-1.5 rounded-lg hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
          </div>
          <div className="text-xs text-slate-400">صفحه {toPersianDigits(page)} از {toPersianDigits(pageCount)}</div>
        </div>
      </div>
    </div>
  );
}