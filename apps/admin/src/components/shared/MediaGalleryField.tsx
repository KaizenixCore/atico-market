import React, { useCallback, useRef, useState } from 'react';
import { Upload, Library, Star, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaLibraryModal } from './MediaLibraryModal';
import { uploadFileToMedusa, validateMediaFile, displayMediaUrl } from '@/lib/media-upload';
import { getMediaSpec, mediaSpecHint } from '@atico/content-core';

export interface MediaGalleryFieldProps {
  label: string;
  value: string[];
  onChange: (urls: string[]) => void;
  /** URL تصویر شاخص (فقط‌خواندنی) — بج ⭐ شاخص */
  thumbnail?: string;
  /** با کلیک «تصویر شاخص شود» — گالری هرگز thumbnail را مستقل تغییر نمی‌دهد */
  onSetThumbnail?: (url: string) => void;
  /** بعد از حذف یک آیتم — برای اصلاح thumbnail توسط والد */
  onRemoveItem?: (url: string) => void;
  /** G61-S4c-B2e-6b — quick: ناحیهٔ رسانهٔ شاخص در بالای گالری نمایش داده می‌شود؛
      پس خودِ گالری عکس شاخص را دوباره رندر نکند (هیچ تکراری). */
  excludeThumbnail?: boolean;
  maxItems?: number;
  accept?: 'image' | 'video' | 'all';
  specKey?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
}

/**
 * C-3-3 — گالری چندتصویرهٔ (multiple) برای فیلدهایی مثل images محصول.
 * از همان زیرساخت مشترک (uploadFileToMedusa + MediaLibraryModal + media-specs) استفاده می‌کند؛
 * فقط struct ورودی/خروجی آن آرایه است.
 */
export function MediaGalleryField({
  label, value, onChange, thumbnail, onSetThumbnail, onRemoveItem,
  maxItems = 10, accept = 'image', specKey, hint, required = false, disabled = false,
  excludeThumbnail = false,
}: MediaGalleryFieldProps) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadItems, setUploadItems] = useState<Array<{ name: string; status: 'queued' | 'uploading' | 'done' | 'error'; error?: string }>>([]);
  const [dragOver, setDragOver] = useState(false);
  // G61-S4c-B2e-3 — drag-to-reorder (additive; up/down buttons still work).
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const allowVideo = accept !== 'image';
  const spec = specKey ? getMediaSpec(specKey) : undefined;
  const specHint = spec ? mediaSpecHint(spec) : (hint || 'jpg/jpeg/png/webp/avif/gif · تا ۵MB');
  const acceptStr = allowVideo ? 'image/*,.mp4,.webm,video/mp4,video/webm' : 'image/jpeg,image/png,image/webp,image/avif,image/gif';

  const list = Array.isArray(value) ? value : [];

  const pushUrls = useCallback((urls: string[]) => {
    const next = [...list.filter(u => !urls.includes(u)), ...urls].slice(0, maxItems);
    onChange(next);
  }, [list, maxItems, onChange]);

  const move = useCallback((url: string, dir: -1 | 1) => {
    const i = list.indexOf(url);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }, [list, onChange]);

  const remove = useCallback((url: string) => {
    const next = list.filter(u => u !== url);
    onChange(next);
    onRemoveItem?.(url);
  }, [list, onChange, onRemoveItem]);

  const handleUploadBatch = useCallback(async (fileList: FileList | File[]) => {
    if (disabled) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setErr(null);
    setUploading(true);
    setUploadItems(files.map((f) => ({ name: f.name, status: 'queued' as const })));

    const results = await Promise.allSettled(files.map(async (file, idx) => {
      const v = validateMediaFile(file, { allowVideo, maxSizeMB: spec?.maxSizeMB });
      if (!v.ok) throw new Error(v.error || 'فایل نامعتبر');
      setUploadItems((prev) => prev.map((it, i) => (i === idx ? { ...it, status: 'uploading' as const } : it)));
      return uploadFileToMedusa(file);
    }));

    const okUrls: string[] = results
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .filter((u): u is string => Boolean(u));
    setUploadItems((prev) => prev.map((it, i) => {
      const r = results[i];
      if (r.status === 'fulfilled') return { ...it, status: 'done' as const };
      return { ...it, status: 'error' as const, error: r.reason?.message || 'آپلود نشد' };
    }));

    if (okUrls.length > 0) pushUrls(okUrls);
    if (results.some((r) => r.status === 'rejected')) setErr('برخی فایلها آپلود نشدند — جزئیات در فهرست بالا');
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [allowVideo, disabled, pushUrls, spec]);

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">{label}{required && <span className="text-rose-500 ml-1">*</span>}</label>

      {list.length === 0 ? (
        <div
          role="button" tabIndex={disabled ? -1 : 0}
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); const fs = e.dataTransfer.files; if (fs && fs.length > 0 && !disabled) void handleUploadBatch(fs); }}
          onClick={() => !disabled && !uploading && fileInputRef.current?.click()}
          className={cn('border-2 border-dashed rounded-xl text-center cursor-pointer select-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40', dragOver ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300', disabled && 'opacity-60 pointer-events-none')}
          style={{ minHeight: 110 }}
        >
          <input ref={fileInputRef} type="file" multiple accept={acceptStr} className="hidden" onChange={(e) => { const fs = e.target.files; if (fs && fs.length > 0) void handleUploadBatch(fs); }} />
          <div className="flex flex-col items-center justify-center gap-1.5 py-4 px-2">
            {uploading ? <span className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" /> : <Upload size={18} className="text-slate-400" />}
            <p className="text-xs font-semibold text-slate-700">{dragOver ? 'رها کنید!' : 'تصویر را اینجا رها کنید'}</p>
            <button type="button" onClick={(e) => { e.stopPropagation(); if (!disabled) setLibraryOpen(true); }} className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium hover:bg-slate-200"><Library size={12} /> انتخاب از کتابخانه</button>
            <p className="text-[10px] text-slate-400">{specHint}</p>
          </div>
          {uploadItems.length > 0 && (
            <ul className="w-full mt-1 space-y-1 text-left">
              {uploadItems.map((it, i) => (
                <li key={`${it.name}-${i}`} className="flex items-center gap-2 px-2 py-1 rounded bg-slate-100 text-[11px]">
                  {it.status === 'uploading' ? <span className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin shrink-0" />
                    : it.status === 'done' ? <span className="text-emerald-600 shrink-0">✓</span>
                    : it.status === 'error' ? <span className="text-rose-500 shrink-0">✕</span>
                    : <span className="w-3 shrink-0" />}
                  <span className="flex-1 truncate text-slate-600">{it.name}</span>
                  <span className={it.status === 'error' ? 'text-rose-500 shrink-0' : 'text-slate-400 shrink-0'}>
                    {it.status === 'queued' ? 'در صف' : it.status === 'uploading' ? 'در حال آپلود…' : it.status === 'done' ? 'انجام شد' : (it.error || 'خطا')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
            {list.map((url, idx) => {
              const isThumb = thumbnail === url;
              const isFirst = idx === 0;
              // G61-S4c-B2e-6b — the featured image lives in its own preview box
              // above the gallery; never repeat it inside the grid.
              if (excludeThumbnail && isThumb) return null;
              return (
                <div key={url}
                  draggable={!disabled}
                  onDragStart={(e) => { setDragIdx(idx); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragOver={(e) => { if (dragIdx !== null && dragIdx !== idx) e.preventDefault(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx === null || dragIdx === idx) { setDragIdx(null); return; }
                    const next = [...list];
                    const [moved] = next.splice(dragIdx, 1);
                    next.splice(idx, 0, moved);
                    onChange(next);
                    setDragIdx(null);
                  }}
                  onDragEnd={() => setDragIdx(null)}
                  className={cn('group relative aspect-square rounded-lg overflow-hidden border-2 bg-slate-50', isThumb ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200', dragIdx === idx && 'opacity-50')}>
                  <img src={displayMediaUrl(url)} alt="" loading="lazy" draggable={false} className="w-full h-full object-cover" onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.25'; }} />
                  {isThumb && <span className="absolute top-1 right-1 inline-flex items-center gap-0.5 text-[9px] bg-amber-500 text-white px-1 py-0.5 rounded-full font-bold"><Star size={8} className="fill-white" />شاخص</span>}
                  {isFirst && !isThumb && <span className="absolute top-1 left-1 text-[8px] bg-black/60 text-white px-1 py-0.5 rounded-full">تصویر اول</span>}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1">
                    <div className="flex gap-1">
                      <button type="button" title="بالا" aria-label="انتقال به بالا" disabled={idx === 0 || disabled} onClick={() => move(url, -1)} className="p-1 rounded bg-white/90 text-slate-700 hover:bg-white disabled:opacity-30"><ArrowUp size={12} /></button>
                      <button type="button" title="پایین" aria-label="انتقال به پایین" disabled={idx === list.length - 1 || disabled} onClick={() => move(url, 1)} className="p-1 rounded bg-white/90 text-slate-700 hover:bg-white disabled:opacity-30"><ArrowDown size={12} /></button>
                      <button type="button" title="حذف" aria-label="حذف تصویر" disabled={disabled} onClick={() => remove(url)} className="p-1 rounded bg-white/90 text-rose-600 hover:bg-white"><Trash2 size={12} /></button>
                    </div>
                    {!isThumb && onSetThumbnail && (
                      <button type="button" title="تصویر شاخص شود" aria-label="تصویر شاخص شود" disabled={disabled} onClick={() => onSetThumbnail(url)} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 text-amber-600 hover:bg-white text-[9px] font-medium"><Star size={9} />شاخص شود</button>
                    )}
                  </div>
                </div>
              );
            })}
            {list.length < maxItems && (
              <button type="button" disabled={disabled} onClick={() => !disabled && fileInputRef.current?.click()}
                className="aspect-square rounded-lg border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-300 hover:text-indigo-500 flex items-center justify-center text-[11px]">
                <Upload size={16} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={disabled} onClick={() => setLibraryOpen(true)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium hover:bg-slate-200"><Library size={12} /> انتخاب از کتابخانه</button>
            <span className="text-[10px] text-slate-400">{list.length}{maxItems ? ` از ${maxItems}` : ''} · {specHint}</span>
          </div>
        </>
      )}

      {err && <div role="alert" className="text-[11px] text-rose-600">{err}</div>}
      <input ref={fileInputRef} type="file" multiple accept={acceptStr} className="hidden" onChange={(e) => { const fs = e.target.files; if (fs && fs.length > 0) void handleUploadBatch(fs); }} />
      <MediaLibraryModal open={libraryOpen} onClose={() => setLibraryOpen(false)} onSelect={(fs) => pushUrls(fs.map(f => f.url))} multiple allowVideo={allowVideo} />
    </div>
  );
}
