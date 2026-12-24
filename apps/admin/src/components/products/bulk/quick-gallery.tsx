/**
 * G61-S4c-B2e-8i — COMPACT «تصاویر» gallery for the quick-create modal (Tab 1).
 *
 * Replaces the old full-width MediaGalleryField inside the narrow column —
 * the 1:1 featured preview, tiny thumbnails, overlapping featured button and
 * the duplicated «n از ۱۰» line are gone. This is a PRESENTATION wrapper: every
 * behavior (upload + 5MB cap, library pick, set-featured, remove, 10-image cap,
 * video add) reuses the SAME shared stack as MediaGalleryField —
 * uploadFileToMedusa / validateMediaFile / MediaLibraryModal / getMediaSpec and
 * the ProductForm video bundle handlers. No endpoint, no new form, no writes.
 */
import React, { useRef, useState } from 'react';
import { Library, Plus, Star, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaLibraryModal } from '@/components/shared/MediaLibraryModal';
import { uploadFileToMedusa, validateMediaFile } from '@/lib/media-upload';
import { getMediaSpec } from '@atico/content-core';
import { useToast } from '@/components/ui/Toast';
import { QUICK_GALLERY_MAX_IMAGES, quickGalleryAdd } from './quick-product-core';
import type { QuickVideoBundle } from './quick-ui';

export interface QuickGalleryProps {
  images: string[];
  thumbnail: string;
  onChange: (urls: string[]) => void;
  onSetThumbnail: (url: string) => void;
  onRemoveItem?: (url: string) => void;
  /** ProductForm's video handlers (reused — no new video logic). */
  video?: QuickVideoBundle;
}

export function QuickGallery({
  images,
  thumbnail,
  onChange,
  onSetThumbnail,
  onRemoveItem,
  video,
}: QuickGalleryProps) {
  const list = Array.isArray(images) ? images.filter((u) => typeof u === 'string') : [];
  const thumb = typeof thumbnail === 'string' ? thumbnail : '';
  const spec = getMediaSpec('product-gallery');
  const acceptStr = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
  const fileRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const { pushToast } = useToast();

  const removeUrl = (url: string): void => {
    onChange(list.filter((u) => u !== url));
    onRemoveItem?.(url);
  };

  const appendUrls = (urls: unknown[]): void => {
    const { urls: next, duplicate } = quickGalleryAdd(list, urls);
    if (duplicate) pushToast('این تصویر قبلاً افزوده شده است.', 'error');
    if (next.length !== list.length) onChange(next);
  };

  const handleUploadBatch = async (fileList: FileList | File[]): Promise<void> => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const results = await Promise.allSettled(files.map(async (file) => {
        const v = validateMediaFile(file, { allowVideo: false, maxSizeMB: spec?.maxSizeMB });
        if (!v.ok) throw new Error(v.error || 'فایل نامعتبر');
        return uploadFileToMedusa(file);
      }));
      const okUrls: string[] = results
        .map((r) => (r.status === 'fulfilled' ? r.value : null))
        .filter((u): u is string => Boolean(u));
      if (okUrls.length > 0) {
        const { urls: next, duplicate } = quickGalleryAdd(list, okUrls);
        if (duplicate) pushToast('این تصویر قبلاً افزوده شده است.', 'error');
        if (next.length !== list.length) onChange(next);
      }
      if (results.some((r) => r.status === 'rejected')) pushToast('برخی فایلها آپلود نشدند.', 'error');
    } catch {
      pushToast('خطا در آپلود تصویر.', 'error');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const setFeaturedFrom = (url: string): void => {
    if (!list.includes(url)) return;
    if (thumb === url) return; // already featured — never re-added
    onSetThumbnail(url);
  };

  return (
    <div className="space-y-2">
      {/* ── main preview (4:3) or upload placeholder ─────────────────── */}
      {list.length > 0 && thumb ? (
        <div className="relative aspect-[4/3] w-full max-h-[160px] overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          <img
            src={thumb}
            alt="شاخص"
            loading="lazy"
            className="h-full w-full object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0.3'; }}
          />
          <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
            ★ شاخص
          </span>
          <button
            type="button"
            title="حذف تصویر شاخص"
            aria-label="حذف تصویر شاخص"
            onClick={() => removeUrl(thumb)}
            className="absolute left-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white hover:bg-rose-600 focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <X size={11} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => !uploading && fileRef.current?.click()}
          className="flex aspect-[4/3] w-full max-h-[160px] items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-indigo-300 hover:text-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/40 text-[12px]"
        >
          {uploading ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" /> : <Upload size={15} />}
          {uploading ? 'در حال آپلود…' : 'آپلود تصویر'}
        </button>
      )}

      {/* ── thumbnail strip: 5 cols, featured ring, star/x overlay INSIDE cell ── */}
      {list.length > 0 && (
        <div className="grid grid-cols-5 gap-1.5">
          {list.map((url) => {
            const isThumb = url === thumb;
            return (
              <div
                key={url}
                className={cn(
                  'group relative aspect-square overflow-hidden rounded-md bg-slate-50',
                  isThumb && 'ring-2 ring-violet-500'
                )}
              >
                <button
                  type="button"
                  onClick={() => setFeaturedFrom(url)}
                  onKeyDown={(e) => {
                    if (e.key === 'Delete' || e.key === 'Backspace') {
                      e.preventDefault();
                      removeUrl(url);
                    }
                  }}
                  title={isThumb ? 'تصویر شاخص' : 'انتخاب به‌عنوان شاخص (Enter)'}
                  aria-label={isThumb ? 'تصویر شاخص' : 'انتخاب به‌عنوان شاخص'}
                  aria-pressed={isThumb}
                  className="h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0.25'; }}
                  />
                  {isThumb && (
                    <span className="absolute right-0.5 top-0.5 rounded-full bg-violet-500/90 p-0.5 text-white">
                      <Star size={9} className="fill-white" />
                    </span>
                  )}
                </button>
                <div
                  className="absolute inset-0 bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 flex items-center justify-center gap-1 rounded-md"
                  aria-hidden="true"
                >
                  {!isThumb && (
                    <button
                      type="button"
                      title="شاخص شود"
                      aria-label="شاخص شود"
                      onClick={() => setFeaturedFrom(url)}
                      className="rounded bg-white/90 p-1 text-violet-700 hover:bg-white"
                    >
                      <Star size={11} className="fill-white" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="حذف"
                    aria-label="حذف تصویر"
                    onClick={() => removeUrl(url)}
                    className="rounded bg-white/90 p-1 text-rose-600 hover:bg-white"
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            );
          })}
          {list.length < QUICK_GALLERY_MAX_IMAGES && (
            <button
              type="button"
              onClick={() => !uploading && fileRef.current?.click()}
              title="آپلود تصویر"
              className="flex aspect-square items-center justify-center rounded-md border border-dashed border-slate-300 text-slate-400 hover:border-indigo-300 hover:text-indigo-500"
            >
              {uploading ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" /> : <Upload size={14} />}
            </button>
          )}
        </div>
      )}
{/* ── actions + ONE guide line (counter text lives in the header) ── */}
      <div className="flex h-8 flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setLibraryOpen(true)}
          disabled={list.length >= QUICK_GALLERY_MAX_IMAGES}
          className="inline-flex h-7 items-center gap-1 rounded-lg bg-slate-100 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-200 disabled:opacity-50"
        >
          <Library size={11} /> انتخاب از کتابخانه
        </button>
        {video && (
          <button
            type="button"
            onClick={() => setVideoOpen((v) => !v)}
            aria-expanded={videoOpen}
            className={cn('inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium', videoOpen ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}
          >
            <Plus size={11} /> ویدیو{video.videos.length ? ` (${video.videos.length})` : ''}
          </button>
        )}
      </div>
      <p title="4:3 · حداکثر 5MB · 1200×840" className="truncate text-[10px] text-slate-400">
        4:3 · حداکثر 5MB · 1200×840
      </p>

      {/* ── video editor (same ProductForm handlers, compact) ────────── */}
      {video && videoOpen && (
        <div className="space-y-1.5 rounded-lg bg-slate-50 p-2">
          <textarea
            value={video.newVideoUrl}
            onChange={(e) => video.setNewVideoUrl(e.target.value)}
            rows={2}
            dir="ltr"
            placeholder="لینک یوتیوب/آپارات یا کد جاسازی"
            className={cn('h-auto w-full resize-none rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left font-mono text-[11px] text-slate-800 outline-none focus:border-indigo-400', video.videoInputError && 'border-rose-300')}
          />
          {video.videoInputError && <p className="text-[11px] text-rose-600">{video.videoInputError}</p>}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={video.onAddVideo}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-indigo-600 px-2 text-[11px] font-bold text-white hover:bg-indigo-700"
            >
              <Plus size={11} /> افزودن ویدیو
            </button>
            <button
              type="button"
              onClick={() => video.setShowVideoEmbed(!video.showVideoEmbed)}
              className="inline-flex h-7 items-center rounded-lg bg-slate-100 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-200"
            >
              {video.showVideoEmbed ? 'انصراف' : 'کد جاسازی'}
            </button>
          </div>
          {video.showVideoEmbed && (
            <textarea
              value={video.embedSnippet}
              onChange={(e) => video.setEmbedSnippet(e.target.value)}
              rows={2}
              dir="ltr"
              placeholder="<iframe …>"
              className="h-auto w-full resize-none rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left font-mono text-[11px] text-slate-800 outline-none focus:border-indigo-400"
            />
          )}
          {video.videos.length > 0 && (
            <ul className="space-y-1">
              {video.videos.map((v, i) => (
                <li key={`${v.url}-${i}`} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[11px]">
                  <span className="flex-1 truncate text-slate-600" dir="ltr" title={v.url}>{v.url}</span>
                  <button type="button" onClick={() => video.onRemoveVideo(i)} title="حذف ویدیو" className="text-rose-500 hover:text-rose-700">
                    <X size={11} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        multiple
        accept={acceptStr}
        className="hidden"
        onChange={(e) => {
          const fs = e.target.files;
          if (fs && fs.length > 0) void handleUploadBatch(fs);
        }}
      />
      <MediaLibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelect={(fs) => appendUrls(fs.map((f) => f.url))}
        multiple
        allowVideo={false}
      />
    </div>
  );
}