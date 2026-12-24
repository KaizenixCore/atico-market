import React, { useState } from 'react';
import { ChevronDown, Loader2, Save, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * SectionCard — reusable admin editor wrapper (same look/behavior as hero &
 * categories cards in HomeBuilderPage). Props carry all state/handlers so the
 * inner content stays dumb. Future sections (best sellers, brands, ...) reuse
 * this to get the collapsible card + dirty badge + status pill + save/publish
 * footer for free.
 */
interface Props {
  /** Card title — can be a plain string or a richer node (icon + label). */
  title: React.ReactNode
  open: boolean
  onToggle: () => void
  dirty: boolean
  status: string
  saving: boolean
  publishing: boolean
  canPublish: boolean
  busy?: boolean
  publishHint?: string
  validationText?: string | null
  children: React.ReactNode
  onSave: () => void
  onPublish: () => void
  footerHint?: string
}

export function SectionCard(p: Props) {
  return (
    <div className="mt-5 bg-white rounded-2xl card-shadow">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
        <button
          type="button"
          onClick={p.onToggle}
          aria-expanded={p.open}
          className="flex items-center gap-2 min-w-0 text-left"
        >
          <ChevronDown className={cn('w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200', p.open ? '' : '-rotate-90')} />
          <span className="text-sm font-bold text-slate-800">{p.title}</span>
          {p.dirty && <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" title="تغییر ذخیره‌نشده" />}
          <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold', p.status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
            {p.status === 'published' ? '🟢 منتشرشده' : 'پیش‌نویس'}
          </span>
        </button>
      </div>

      {p.open && (
        <div className="px-5 py-4 space-y-4">
          {p.busy ? (
            <div className="flex items-center justify-center py-6 text-slate-400"><Loader2 className="w-5 h-5 animate-spin ml-2" /> در حال بارگذاری...</div>
          ) : (
            <>
              {p.children}

              {/* اعتبارسنجی */}
              <div className="flex items-center gap-2 pt-2">
                {p.canPublish ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 text-xs"><CheckCircle2 size={13} /> آمادهٔ انتشار{p.footerHint ? ` · ${p.footerHint}` : ''}</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-600 text-xs"><AlertCircle size={13} /> {p.validationText || 'تکمیل پیش‌نیازها'}</span>
                )}
              </div>

              {/* اکشن‌ها */}
              <div className="flex items-center justify-between gap-2 pt-4 border-t border-slate-100">
                <span className={cn('text-xs font-semibold', p.dirty ? 'text-amber-700' : 'text-slate-400')}>
                  {p.dirty ? '● تغییرات ذخیره‌نشده' : (p.status === 'published' ? 'منتشرشده ✓' : 'پیش‌نویس')}
                </span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={p.onSave} disabled={!p.dirty || p.saving} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40">
                    {p.saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} ذخیرهٔ پیش‌نویس
                  </button>
                  <button
                    type="button"
                    onClick={p.onPublish}
                    disabled={!p.canPublish || p.publishing || p.saving}
                    title={!p.canPublish && p.publishHint ? p.publishHint : undefined}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f47b20] text-white text-xs font-bold hover:bg-[#e06a10] disabled:opacity-50"
                  >
                    {p.publishing ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} انتشار این بخش
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}