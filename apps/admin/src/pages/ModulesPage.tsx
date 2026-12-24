import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, RefreshCw, Boxes } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';
import {
  getModules,
  type ModuleItem,
} from '@/lib/modules-api';
import { useModules } from '@/lib/modules-context';
import { ModuleCard } from '@/components/modules/ModuleCard';
import { ModuleCardSkeleton } from '@/components/modules/ModuleCardSkeleton';
import { ModuleGrid } from '@/components/modules/ModuleGrid';
import { TelegramPage } from './TelegramPage';
import { TorobPage } from './TorobPage';

type ToastType = 'success' | 'error';
interface Toast {
  message: string;
  type: ToastType;
  id: number;
}

// ─── Toast (الگوی موجود در پنل) ─────────────────────────────────────────
function ToastContainer({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 max-w-sm w-full px-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium backdrop-blur-sm animate-in slide-in-from-bottom-2 rtl',
            toast.type === 'success' && 'bg-emerald-600 text-white',
            toast.type === 'error' && 'bg-rose-600 text-white'
          )}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}
function TelegramSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-6 w-40 rounded-full bg-slate-100 animate-pulse" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-11 rounded-xl bg-slate-100 animate-pulse" />
        ))}
      </div>
      <div className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
    </div>
  );
}

function TorobSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-6 w-40 rounded-full bg-slate-100 animate-pulse" />
      <div className="h-72 rounded-2xl bg-slate-100 animate-pulse" />
      <div className="h-48 rounded-2xl bg-slate-100 animate-pulse" />
    </div>
  );
}

export function ModulesPage() {
  const { toggle: toggleModuleCtx } = useModules();
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  // ── View مدیریت (لیست ماژول‌ها یا نمای ربات تلگرام/ترب — داخل همان صفحه، بدون Route مجزا) ──
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeView, setActiveView] = useState<'list' | 'telegram' | 'torob'>(() =>
    searchParams.get('view') === 'telegram' ? 'telegram'
    : searchParams.get('view') === 'torob' ? 'torob'
    : 'list'
  );

  // همگام‌سازی با URL (برای Back/Forward مرورگر)
  useEffect(() => {
    const view = searchParams.get('view');
    setActiveView(
      view === 'telegram' ? 'telegram' : view === 'torob' ? 'torob' : 'list'
    );
  }, [searchParams]);

  const openTelegram = useCallback(() => {
    setActiveView('telegram');
    setSearchParams({ view: 'telegram' }, { replace: true });
  }, [setSearchParams]);

  const openTorob = useCallback(() => {
    setActiveView('torob');
    setSearchParams({ view: 'torob' }, { replace: true });
  }, [setSearchParams]);

  const backToList = useCallback(() => {
    setActiveView('list');
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  const showToast = useCallback((message: string, type: ToastType) => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev, { message, type, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const fetchModules = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getModules();
      setModules(data.modules || []);
    } catch (err: any) {
      setLoadError(err?.message || 'خطا در دریافت ماژول‌ها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

// ─── تغییر وضعیت با رویکرد خوش‌بینانه (Optimistic) ─────────────────────
  const handleToggle = useCallback(
    async (mod: ModuleItem) => {
      if (pendingKeys.has(mod.key)) return;

      // ۱) بلافاصله سوییچ به‌صورت خوش‌بینانه تغییر و قفل می‌شود
      setPendingKeys((prev) => new Set(prev).add(mod.key));
      setModules((prev) =>
        prev.map((m) => (m.key === mod.key ? { ...m, is_active: !m.is_active } : m))
      );

      try {
        // ۲) درخواست به سرور (از طریق کانتکست تا سایدبار هم بدون رفرش آپدیت شود)
        const updated = await toggleModuleCtx(mod.key);
        if (!updated) {
          throw new Error('پاسخ نامعتبر از سرور');
        }

        // ۳) در صورت موفقیت، وضعیت commit می‌شود
        setModules((prev) =>
          prev.map((m) => (m.key === updated.key ? updated : m))
        );
        showToast(
          updated.is_active
            ? `ماژول «${updated.name}» فعال شد`
            : `ماژول «${updated.name}» غیرفعال شد`,
          'success'
        );
      } catch (err: any) {
        // ۴) در صورت خطا، سوییچ به حالت قبلی برمی‌گردد و Toast خطا نمایش داده می‌شود
        setModules((prev) =>
          prev.map((m) =>
            m.key === mod.key ? { ...m, is_active: !m.is_active } : m
          )
        );
        showToast(err?.message || 'خطا در تغییر وضعیت ماژول', 'error');
      } finally {
        setPendingKeys((prev) => {
          const next = new Set(prev);
          next.delete(mod.key);
          return next;
        });
      }
    },
    [pendingKeys, showToast]
  );

  // نمای ربات تلگرام — داخل همان صفحه، کامپوننت یکپارچه (SPA) و بدون مسیر مجزا
  if (activeView === 'telegram') {
    return (
      <Suspense fallback={<TelegramSkeleton />}>
        <TelegramPage onBack={backToList} />
      </Suspense>
    );
  }

  // نمای ترب — همان الگوی تلگرام
  if (activeView === 'torob') {
    return (
      <Suspense fallback={<TorobSkeleton />}>
        <TorobPage onBack={backToList} />
      </Suspense>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ماژول‌ها"
        subtitle="مدیریت افزونه‌ها و سرویس‌های متصل به فروشگاه آتیکو"
      >
        <button
          type="button"
          onClick={fetchModules}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          بروزرسانی
        </button>
      </PageHeader>

      {loading ? (
        <ModuleGrid>
          {Array.from({ length: 6 }).map((_, i) => (
            <ModuleCardSkeleton key={i} />
          ))}
        </ModuleGrid>
      ) : loadError ? (
        <div className="bg-rose-50 border border-rose-100 rounded-2xl p-8 text-center">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
          <p className="mt-3 text-sm font-medium text-rose-700">{loadError}</p>
          <button
            type="button"
            onClick={fetchModules}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-rose-200 text-sm font-medium text-rose-700 hover:bg-rose-100 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تلاش مجدد
          </button>
        </div>
      ) : modules.length === 0 ? (
        <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-8 text-center">
          <Boxes className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-medium text-slate-500">
            هنوز ماژولی ثبت نشده است.
          </p>
        </div>
      ) : (
        <ModuleGrid>
          {modules.map((mod) => (
            <ModuleCard
              key={mod.id}
              module={mod}
              pending={pendingKeys.has(mod.key)}
              onToggle={handleToggle}
              onManage={
                mod.key === 'telegram_bot' ? openTelegram
                : mod.key === 'torob' ? openTorob
                : undefined
              }
            />
          ))}
        </ModuleGrid>
      )}

      <ToastContainer toasts={toasts} />
    </div>
  );
}