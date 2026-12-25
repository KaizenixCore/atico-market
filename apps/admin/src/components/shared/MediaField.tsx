import React, { useCallback, useRef, useState } from 'react';
import { ChevronDown, Link2, ZoomIn, ImageOff, Upload, Library, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaLibraryModal } from './MediaLibraryModal';
import { uploadFileToMedusa, validateMediaFile, displayMediaUrl } from '@/lib/media-upload';
import { getMediaSpec, computeRatioMismatch, mediaSpecHint } from '@atico/content-core';

export interface MediaFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  required?: boolean;
  recommendedSize?: string;
  hint?: string;
  altValue?: string;
  onAltChange?: (v: string) => void;
  mobileValue?: string;
  onMobileChange?: (v: string) => void;
  disabled?: boolean;
  compact?: boolean;
  multiple?: boolean;
  maxItems?: number;
  accept?: 'image' | 'video' | 'all';
  aspectRatio?: string;
  altRequired?: boolean;
  /** کلید در media-specs.ts — منبع واقعی نسبت/ابعاد پیشنهادی. */
  specKey?: string;
  /**
   * G35-Fix2 — فیت تصویر در قاب پیش‌نمایش. پیش‌فرض `contain` (تصویر کامل دیده شود)؛
   * برای کارت‌هایی که در فروشگاه با `cover` نمایش داده می‌شوند باید `cover` پاس شود
   * تا پیش‌نمایش پنل دقیقاً همان چیزی باشد که کاربر در سایت می‌بیند.
   */
  previewFit?: 'contain' | 'cover';
}

/**
 * A2 — MediaField فشرده: فقط thumbnail انتخاب‌شده + متادیتا + دو دکمه.
 * کتابخانه هرگز inline نیست؛ داخل MediaLibraryModal (portal) باز می‌شود.
 */
export function MediaField({
  label, value, onChange, required, recommendedSize, hint,
  altValue, onAltChange, disabled, compact,
  accept = 'image', aspectRatio, altRequired = false,
  specKey, previewFit = 'contain',
}: MediaFieldProps) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [imgMeta, setImgMeta] = useState<{ w?: number; h?: number } | null>(null);
  const [broken, setBroken] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const allowVideo = accept !== 'image';

  // منبع حقیقت نسبت/ابعاد از media-specs.ts (اگر specKey داده شد)
  const spec = specKey ? getMediaSpec(specKey) : undefined;
  // G35-Fix — اولویت متن راهنما: متن دستیِ فیلد (recommendedSize) ← hint خودِ اسپک
  // ← متن تولیدشده از اسپک ← متن پیش‌فرض. (قبلاً وقتی specKey داده می‌شد متن دستی مرده بود.)
  const specHint =
    recommendedSize ||
    spec?.hint ||
    (spec ? mediaSpecHint(spec) : hint || 'jpg/jpeg/png/webp/avif/gif · تا ۵MB');
  const [ratioWarn, setRatioWarn] = useState<string | null>(null);

  const onImgLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const t = e.currentTarget;
    const w = t.naturalWidth, h = t.naturalHeight;
    setImgMeta({ w, h });
    setBroken(false);
    if (spec) {
      // G26 — اسپکهایی که با object-contain در باکس سیال می‌نشینند
      // (مثل نمادهای اعتماد) هیچ‌وقت بریده نمی‌شوند ⇒ هشدار بریدگی نده.
      if (spec.noCrop) { setRatioWarn(null); return; }
      const m = computeRatioMismatch(w, h, spec.ratio[0], spec.ratio[1]);
      if (m) {
        // محاسبهٔ واقعی درصد بریدگی (نه عدد ثابت):
        setRatioWarn(
          `نسبت این تصویر (${w}×${h}) با نسبت نمایش در سایت (${spec.ratio[0]}:${spec.ratio[1]}) تفاوت دارد؛ ` +
          `حدود ٪${Math.round(m.cropPct).toLocaleString('fa-IR')} از تصویر هنگام نمایش بریده خواهد شد.`
        );
      } else {
        setRatioWarn(null);
      }
    }
  }, [spec]);

  const handleUpload = useCallback(async (file: File) => {
    if (disabled) return;
    setErr(null);
    const v = validateMediaFile(file, { allowVideo, maxSizeMB: spec?.maxSizeMB });
    if (v.ok === false) { setErr(v.error || 'فایل نامعتبر'); return; }
    setUploading(true);
    // G35 — پیش‌نمایش آنی با ObjectURL محلی بلافاصله بعد از انتخاب فایل؛
    // تا وقتی آپلود سرور تمام نشده، فرم‌های والد (مثل کارت دسته‌بندی) مشکی/خالی نمانند.
    const prevValue = value;
    const blobUrl = URL.createObjectURL(file);
    setBroken(false);
    onChange(blobUrl);
    try {
      const url = await uploadFileToMedusa(file);
      onChange(url);
      setBroken(false);
    } catch (e: any) {
      setErr(e?.message || 'آپلود نشد');
      onChange(prevValue); // بازگشت به مقدار قبلی (یا خالی)
    }
    finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      // revoke با تأخیر تا React مقدار نهایی (URL واقعی) را جایگزین src کرده باشد
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
    }
  }, [allowVideo, disabled, onChange, spec, value]);

  const fileName = value ? decodeURIComponent(value.split('/').pop() || '') : '';
  const acceptStr = allowVideo ? 'image/*,.mp4,.webm,video/mp4,video/webm' : 'image/jpeg,image/png,image/webp,image/avif,image/gif';

  // ── حالت خالی ──
  if (!value) {
    return (
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">{label}{required && <span className="text-rose-500 ml-1">*</span>}</label>
        <div
          role="button" tabIndex={disabled ? -1 : 0}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f && !disabled) void handleUpload(f); }}
          onClick={() => !disabled && !uploading && fileInputRef.current?.click()}
          className={cn('border-2 border-dashed rounded-xl text-center cursor-pointer select-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40', dragOver ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300', disabled && 'opacity-60 pointer-events-none')}
          style={{ minHeight: 110 }}
        >
          <input ref={fileInputRef} type="file" accept={acceptStr} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleUpload(f); }} />
          <div className="flex flex-col items-center justify-center gap-1.5 py-4 px-2">
            {uploading ? <span className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" /> : <Upload size={18} className="text-slate-400" />}
            <p className="text-xs font-semibold text-slate-700">{dragOver ? 'رها کنید!' : 'تصویر را اینجا رها کنید'}</p>
            <p className="text-[11px] text-indigo-600">از کامپیوتر انتخاب کنید</p>
            <button type="button" onClick={(e) => { e.stopPropagation(); if (!disabled) setLibraryOpen(true); }} className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium hover:bg-slate-200"><Library size={12} /> انتخاب از کتابخانه</button>
            <p className="text-[10px] text-slate-400">{specHint}</p>
          </div>
        </div>
        {err && <div role="alert" className="text-[11px] text-rose-600">{err}</div>}
        <MediaLibraryModal open={libraryOpen} onClose={() => setLibraryOpen(false)} onSelect={(fs) => { if (fs[0]) { onChange(fs[0].url); setBroken(false); } }} allowVideo={allowVideo} />
      </div>
    );
  }

  // ── حالت پُر ──
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">{label}{required && <span className="text-rose-500 ml-1">*</span>}</label>
      <div className="flex items-start gap-3">
        <button type="button" disabled={disabled} aria-label="پیش‌نمایش تصویر" className="relative w-[140px] h-[140px] flex-shrink-0 group rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40" style={{ backgroundImage: 'repeating-conic-gradient(#e7e7e7 0% 25%, #f7f7f7 0% 50%)', backgroundSize: '16px 16px' }}>
          {!broken ? (
            <img src={displayMediaUrl(value)} alt={altValue || 'پیش‌نمایش'} loading="lazy" onLoad={onImgLoad} onError={() => setBroken(true)} className={cn('w-full h-full', previewFit === 'cover' ? 'object-cover object-center' : 'object-contain')} />
          ) : (
            <span className="w-full h-full flex flex-col items-center justify-center gap-1 text-slate-400" title={`URL: ${value}`}><ImageOff size={22} /><span className="text-[9px] px-1 text-center">{fileName || 'تصویر یافت نشد'}</span></span>
          )}
          <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100"><ZoomIn size={18} className="text-white" /></span>
        </button>
        <div className="flex flex-col gap-1.5 min-w-0 flex-1">
          <p className="text-[11px] text-slate-600 truncate" title={value}>{fileName || value}</p>
          {ratioWarn && (
            <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] leading-5 text-amber-800 no-underline mt-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{ratioWarn}</span>
            </p>
          )}
          {imgMeta?.w && imgMeta?.h ? (
            <p className="text-[11px] text-slate-400">{imgMeta.w}×{imgMeta.h}px{aspectRatio ? ` · ${aspectRatio}` : ''}</p>
          ) : (
            <p className="text-[10px] text-slate-400">{specHint}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
            <button type="button" onClick={() => { if (!disabled) fileInputRef.current?.click(); }} disabled={disabled} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium hover:bg-slate-200"><Upload size={12} /> تغییر تصویر</button>
            <button type="button" onClick={() => { if (!disabled) setLibraryOpen(true); }} disabled={disabled} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium hover:bg-slate-200"><Library size={12} /> از کتابخانه</button>
            <button type="button" onClick={() => { if (!disabled) { onChange(''); setBroken(false); setImgMeta(null); } }} disabled={disabled} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-[11px] font-medium hover:bg-rose-100">حذف</button>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">{specHint}</p>
        </div>
      </div>
      {onAltChange && (
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mt-1 mb-0.5">متن جایگزین (alt){altRequired && <span className="text-rose-500 ml-1">*</span>}</label>
          <input dir="rtl" value={altValue ?? ''} onChange={(e) => onAltChange(e.target.value)} disabled={disabled} placeholder="برای SEO و screen reader لازم است" className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20 border-slate-200 dark:border-slate-700" />
        </div>
      )}
      <AdvancedUrl value={value} onChange={(u) => { onChange(u); setBroken(false); }} disabled={disabled} />
      {err && <div role="alert" className="text-[11px] text-rose-600">{err}</div>}
      <input ref={fileInputRef} type="file" accept={acceptStr} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleUpload(f); }} />
      <MediaLibraryModal open={libraryOpen} onClose={() => setLibraryOpen(false)} onSelect={(fs) => { if (fs[0]) { onChange(fs[0].url); setBroken(false); } }} allowVideo={allowVideo} />
    </div>
  );
}

function AdvancedUrl({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen((s) => !s)} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600" aria-expanded={open}>
        <ChevronDown className={cn('w-3 h-3 transition-transform', open && 'rotate-180')} />
        <Link2 size={11} /> روش پیشرفته: استفاده از آدرس تصویر
      </button>
      {open && (
        <input type="text" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder="/images/... یا https://..." className="mt-1 w-full px-3 py-1.5 text-left text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20 font-variant-numeric tabular-nums" />
      )}
    </div>
  );
}
