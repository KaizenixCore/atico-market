import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  PlugZap,
  Send,
  FolderTree,
  ClipboardList,
  KeyRound,
  FileText,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';
import {
  telegramApi,
  type TelegramPublicSettings,
  type TelegramSettings,
  type TelegramStatus,
} from '@/lib/telegram-api';
import { ConnectionTab } from '@/components/telegram/ConnectionTab';
import { ScheduleSettingsModal } from '@/components/telegram/ScheduleSettingsModal';
import { QueueTab } from '@/components/telegram/QueueTab';
import { CategoriesTab } from '@/components/telegram/CategoriesTab';
import { LogsTab } from '@/components/telegram/LogsTab';
import { CredentialsTab } from '@/components/telegram/CredentialsTab';
import { TemplateTab } from '@/components/telegram/TemplateTab';

type TabId = 'connection' | 'credentials' | 'queue' | 'categories' | 'logs' | 'template';
type ToastType = 'success' | 'error';

interface Toast {
  message: string;
  type: ToastType;
  id: number;
}

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'connection', label: 'اتصال', icon: <PlugZap className="w-4 h-4" /> },
  { id: 'credentials', label: 'اعتبارنامه‌ها', icon: <KeyRound className="w-4 h-4" /> },
  { id: 'queue', label: 'صف ارسال', icon: <Send className="w-4 h-4" /> },
  { id: 'categories', label: 'دسته‌بندی‌ها', icon: <FolderTree className="w-4 h-4" /> },
  { id: 'template', label: 'قالب پیام', icon: <FileText className="w-4 h-4" /> },
  { id: 'logs', label: 'گزارش‌ها', icon: <ClipboardList className="w-4 h-4" /> },
];

function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 max-w-sm w-full px-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium backdrop-blur-sm animate-in slide-in-from-bottom-2 rtl',
            toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          )}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="flex-shrink-0 rounded-lg p-1 hover:bg-white/20 transition-colors"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function TelegramPage({ onBack }: { onBack?: () => void }) {
  const [tab, setTab] = useState<TabId>('connection');
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [settings, setSettings] = useState<TelegramPublicSettings | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev, { message, type, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const st = await telegramApi.status();
      setStatus(st);
    } catch (err: any) {
      setStatus((prev) =>
        prev
          ? { ...prev, detail: err?.message || 'خطا', lastError: err?.message || 'خطا' }
          : {
              state: 'disconnected',
              connected: false,
              checkedAt: null,
              detail: err?.message || 'خطا',
              lastError: err?.message || 'خطا',
              apiBase: '',
              usingRelay: false,
              hasToken: false,
              hasApiBase: false,
              hasRelaySecret: false,
              apiBaseHost: null,
              diagnostic: String(err?.message || ''),
            }
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      setSettings(await telegramApi.getSettings());
    } catch {
      // مرحله‌ای اختیاری؛ بدون تنظیمات هم صفحه کار می‌کند
    }
  }, []);

  useEffect(() => {
    loadStatus();
    loadSettings();
  }, [loadStatus, loadSettings]);

  // Poll سبک: هر ۶۰ ثانیه فقط وقتی صفحه باز و قابل‌مشاهده باشد
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') loadStatus();
    }, 60000);
    const onVis = () => {
      if (document.visibilityState === 'visible') loadStatus();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [loadStatus]);

  const handleTest = useCallback(async () => {
    setTesting(true);
    try {
      const st = await telegramApi.testConnection();
      setStatus(st);
      showToast(
        st.connected ? 'اتصال برقرار است' : st.detail || 'اتصال برقرار نشد',
        st.connected ? 'success' : 'error'
      );
    } catch (err: any) {
      showToast(err?.message || 'خطا در تست اتصال', 'error');
    } finally {
      setTesting(false);
    }
  }, [showToast]);

  const handleSaveSettings = useCallback(
    async (patch: Partial<TelegramSettings>) => {
      setSettingsSaving(true);
      try {
        const s = await telegramApi.saveSettings(patch);
        setSettings(s);
        showToast('تنظیمات با موفقیت ذخیره شد');
        setSettingsOpen(false);
      } catch (err: any) {
        showToast(err?.message || 'خطا در ذخیره تنظیمات', 'error');
      } finally {
        setSettingsSaving(false);
      }
    },
    [showToast]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="ربات تلگرام"
        subtitle="مدیریت اتصال، صف ارسال محصولات، دسته‌بندی‌ها و گزارش‌ها"
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
            بازگشت به ماژول‌ها
          </button>
        )}
      </PageHeader>

      {/* تب‌ها */}
      <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2 card-shadow border border-slate-100">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all',
              tab === t.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* محتوای تب */}
      <div>
        {tab === 'connection' && (
          <ConnectionTab
            status={status}
            statusLoading={statusLoading}
            settings={settings}
            testing={testing}
            onTest={handleTest}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {tab === 'credentials' && <CredentialsTab notify={showToast} />}
        {tab === 'queue' && <QueueTab notify={showToast} />}
        {tab === 'categories' && <CategoriesTab notify={showToast} />}
        {tab === 'template' && <TemplateTab notify={showToast} />}
        {tab === 'logs' && <LogsTab notify={showToast} />}
      </div>

      {/* Modal تنظیمات ارسال */}
      {settings && (
        <ScheduleSettingsModal
          open={settingsOpen}
          settings={settings.config}
          saving={settingsSaving}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}