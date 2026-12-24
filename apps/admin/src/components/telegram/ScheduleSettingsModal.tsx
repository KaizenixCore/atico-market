import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Save, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TelegramSettings } from '@/lib/telegram-api';

interface ScheduleSettingsModalProps {
  open: boolean;
  settings: TelegramSettings;
  saving: boolean;
  onClose: () => void;
  onSave: (patch: Partial<TelegramSettings>) => Promise<void>;
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
      <span>
        <span className="block text-sm font-medium text-slate-700">{label}</span>
        {hint && <span className="block text-xs text-slate-400 mt-0.5">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative w-11 h-6 flex-shrink-0 rounded-full transition-all duration-200',
          checked ? 'bg-emerald-500' : 'bg-slate-200'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200',
            checked && 'translate-x-5'
          )}
        />
      </button>
    </label>
  );
}

export function ScheduleSettingsModal({
  open,
  settings,
  saving,
  onClose,
  onSave,
}: ScheduleSettingsModalProps) {
  const [channelId, setChannelId] = useState(settings.channel_id || '');
  const [autoSend, setAutoSend] = useState(settings.auto_send);
  const [sendMedia, setSendMedia] = useState(settings.send_media);
  const [scheduleEnabled, setScheduleEnabled] = useState(
    settings.schedule?.enabled ?? false
  );
  const [timesText, setTimesText] = useState(
    (settings.schedule?.times || []).join('، ')
  );
  const [storefrontUrl, setStorefrontUrl] = useState(
    settings.storefront_url || 'https://aticomarket.com'
  );
  const [caption, setCaption] = useState(settings.caption || '');
  const [error, setError] = useState<string | null>(null);
  const firstInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setChannelId(settings.channel_id || '');
      setAutoSend(settings.auto_send);
      setSendMedia(settings.send_media);
      setScheduleEnabled(settings.schedule?.enabled ?? false);
      setTimesText((settings.schedule?.times || []).join('، '));
      setStorefrontUrl(settings.storefront_url || 'https://aticomarket.com');
      setCaption(settings.caption || '');
      setError(null);
      setTimeout(() => firstInput.current?.focus(), 50);
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const parsedTimes = useMemo(() => {
    const items = timesText
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));
    return Array.from(new Set(items)).slice(0, 8);
  }, [timesText]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelId.trim()) {
      setError('شناسه کانال الزامی است (مثل -1002296920201)');
      return;
    }
    if (scheduleEnabled && parsedTimes.length === 0) {
      setError('زمان‌بندی فعال است اما ساعت معتبری وارد نشده است (مثل 09:00)');
      return;
    }
    setError(null);
    await onSave({
      channel_id: channelId.trim(),
      auto_send: autoSend,
      send_media: sendMedia,
      storefront_url: storefrontUrl.trim() || 'https://aticomarket.com',
      caption: caption.trim() || null,
      schedule: {
        enabled: scheduleEnabled,
        times: scheduleEnabled && parsedTimes.length > 0 ? parsedTimes : [],
      },
    });
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Send className="w-5 h-5 text-indigo-600" />
            تنظیمات ارسال به کانال
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">
              شناسه عددی کانال
            </label>
            <input
              ref={firstInput}
              dir="ltr"
              value={channelId}
              onChange={(e) => setChannelId(e.target.value)}
              placeholder="-1002296920201"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition-shadow"
            />
            <p className="text-xs text-slate-400">
              شناسه عددی، نه یوزرنیم — اگر نمی‌دانید از @userinfobot در تلگرام کمک بگیرید.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 space-y-3">
            <Toggle
              checked={autoSend}
              onChange={setAutoSend}
              label="ارسال خودکار"
              hint="وقتی روشن باشد، آیتم‌های در صف خودکار ارسال می‌شوند"
            />
            <Toggle
              checked={sendMedia}
              onChange={setSendMedia}
              label="ارسال با عکس محصول"
              hint="در صورت خطای عکس، به پیام متنی fallback می‌شود"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <Toggle
              checked={scheduleEnabled}
              onChange={setScheduleEnabled}
              label="زمان‌بندی ارسال"
              hint="فقط در ساعت‌های انتخاب‌شده (به‌وقت ایران) ارسال خودکار انجام شود"
            />
            <div className={cn(!scheduleEnabled && 'opacity-40 pointer-events-none')}>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                ساعت‌های ارسال (با ویرگول جدا کنید)
              </label>
              <input
                dir="ltr"
                type="text"
                value={timesText}
                onChange={(e) => setTimesText(e.target.value)}
                placeholder="09:00، 14:00، 21:00"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400"
              />
              {parsedTimes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {parsedTimes.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold"
                      dir="ltr"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">
              آدرس فروشگاه (برای لینک محصول)
            </label>
            <input
              dir="ltr"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition-shadow"
              value={storefrontUrl}
              onChange={(e) => setStorefrontUrl(e.target.value)}
              placeholder="https://aticomarket.com"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">
              متن پایانی پست (اختیاری)
            </label>
            <textarea
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition-shadow"
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="مثلاً: برای خرید به وب‌سایت مراجعه کنید…"
            />
          </div>

          {error && (
            <p className="text-sm text-rose-600 bg-rose-50 rounded-xl px-3 py-2">{error}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-1 pb-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-60"
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}