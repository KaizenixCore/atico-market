import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, Loader2, ZoomIn, Trash2, Copy, Check,
  ChevronLeft, ChevronRight, Upload, ImageOff, Film,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { uploadFileToMedusa, validateMediaFile, displayMediaUrl } from '@/lib/media-upload';
import { getMediaList, deleteMediaFile, type MediaFileEntry } from '@/lib/medusa-client';

export interface MediaLibraryModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (files: MediaFileEntry[]) => void;
  multiple?: boolean;
  allowVideo?: boolean;
}

type SortKey = 'newest' | 'oldest' | 'largest' | 'name';
type TypeFilter = 'all' | 'image' | 'video';

function fmtSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** مودال کتابخانهٔ رسانه — Portal، قفل اسکرول، focus trap، لایت‌باکس. */
export function MediaLibraryModal({ open, onClose, onSelect, multiple = false, allowVideo = false }: MediaLibraryModalProps) {
  const [tab, setTab] = useState<'library' | 'upload'>('library');
  const [files, setFiles] = useState<MediaFileEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [sort, setSort] = useState<SortKey>('newest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lightbox, setLightbox] = useState<MediaFileEntry | null>(null);
  const [libError, setLibError] = useState<string | null>(null);
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadItems, setUploadItems] = useState<Array<{ name: string; status: 'queued' | 'uploading' | 'done' | 'error'; error?: string }>>([]);

  const searchRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerReturnRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const PAGE_SIZE = 24;
  const prevScrollYRef = useRef(0);

  const loadFiles = useCallback(async (pg = 1): Promise<MediaFileEntry[]> => {
    setLoading(true); setLibError(null);
    try {
      const res = await getMediaList({ page: pg, pageSize: PAGE_SIZE, q: q || undefined });
      let list = res.files;
      if (type === 'image') list = list.filter((f) => f.type === 'image');
      else if (type === 'video') list = list.filter((f) => f.type === 'video');
      if (!allowVideo) list = list.filter((f) => f.type === 'image');
      if (sort === 'oldest') list = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      else if (sort === 'largest') list = [...list].sort((a, b) => b.size - a.size);
      else if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
      else list = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setFiles(list); setTotal(res.total); setPage(pg);
      return list;
    } catch (e: any) { setLibError(e?.message || 'خطا در بارگذاری کتابخانه'); return []; }
    finally { setLoading(false); }
  }, [q, type, sort, allowVideo]);

  // debounce q
  useEffect(() => {
    if (!open) return;
    if (searchRef.current) clearTimeout(searchRef.current);
    searchRef.current = setTimeout(() => { setPage(1); void loadFiles(1); }, 300);
    return () => { if (searchRef.current) clearTimeout(searchRef.current); };
  }, [q, type, sort, open, loadFiles]);

  // باز/بسته: قفل اسکرول + focus trap + رستور اسکرول
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    prevScrollYRef.current = window.scrollY;
    document.body.style.overflow = 'hidden';
    triggerReturnRef.current = document.activeElement as HTMLElement | null;
    setTimeout(() => dialogRef.current?.focus(), 10);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && dialogRef.current) {
        const els = dialogRef.current.querySelectorAll<HTMLElement>('button, input, select, [tabindex]');
        if (els.length === 0) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey, true);
      window.scrollTo(0, prevScrollYRef.current);
      triggerReturnRef.current?.focus?.();
    };
  }, [open, onClose]);

  const toggleSelect = (f: MediaFileEntry) => {
    if (!multiple) { onSelect([f]); onClose(); return; }
    setSelectedIds((prev) => (prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]));
  };

  const handleUploadBatch = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploading(true); setLibError(null);
    // وضعیت هر فایل: در صف -> در حال آپلود -> انجام شد / خطا
    setUploadItems(files.map((f) => ({ name: f.name, status: 'queued' as const })));

    const results = await Promise.allSettled(files.map(async (file, idx) => {
      const v = validateMediaFile(file, { allowVideo });
      if (!v.ok) throw new Error(v.error || 'فایل نامعتبر');
      setUploadItems((prev) => prev.map((it, i) => (i === idx ? { ...it, status: 'uploading' as const } : it)));
      return uploadFileToMedusa(file);
    }));

    // نتایج هر فایل جدا (نه all-or-nothing) — موفق‌ها کامل می‌مانند
    const uploadedUrls: string[] = results
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .filter((u): u is string => Boolean(u));
    setUploadItems((prev) => prev.map((it, i) => {
      const r = results[i];
      if (r.status === 'fulfilled') return { ...it, status: 'done' as const };
      return { ...it, status: 'error' as const, error: r.reason?.message || 'آپلود نشد' };
    }));

    if (uploadedUrls.length > 0) {
      // ریفرش کتابخانه تا فایل‌های تازه جسته شوند و در همان حالت انتخاب دیده شوند
      const refreshed = await loadFiles(1);
      const fresh = refreshed.filter((f) => uploadedUrls.includes(f.url) || uploadedUrls.some((u) => u.endsWith(`/${f.name}`)));
      if (multiple) {
        setSelectedIds((prev) => Array.from(new Set([...prev, ...fresh.map((f) => f.id)])));
        setTab('library');
      } else if (fresh[0]) {
        // حالت تک‌انتخابی: مستقیم همان فایلِ تازه‌آپلودشده را انتخاب و ببند
        onSelect(fresh.slice(0, 1));
        onClose();
      }
    } else if (uploadedUrls.length === 0) {
      setLibError('هیچ فایلی آپلود نشد — خطاهای بالا را بررسی کنید');
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDelete = async (f: MediaFileEntry, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!window.confirm(`«${f.name}» حذف شود؟ (اگر در جایی استفاده شده حذف نمی‌شود)`)) return;
    setDeleteMsg(null);
    try {
      const r = await deleteMediaFile(f.id);
      if (r.success) { setSelectedIds((prev) => prev.filter((x) => x !== f.id)); void loadFiles(page); setDeleteMsg('فایل حذف شد'); }
      else setDeleteMsg(r.message || (r.usages?.length ? `در حال استفاده در: ${r.usages.join('، ')}` : 'حذف نشد'));
    } catch (e2: any) { setDeleteMsg(e2?.message || 'خطا در حذف'); }
  };

  useEffect(() => {
    if (open) { setTab('library'); setSelectedIds([]); setPage(1); setQ(''); setType('all'); setSort('newest'); setLightbox(null); setUploadItems([]); void loadFiles(1); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const confirmSelection = () => {
    const chosen = files.filter((f) => selectedIds.includes(f.id));
    if (chosen.length === 0) return;
    onSelect(chosen);
    onClose();
  };

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="کتابخانهٔ رسانه"
        tabIndex={-1}
        className="relative w-full max-w-5xl max-h-[85vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden focus:outline-none rtl"
        dir="rtl"
      >
        {/* header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
            <button type="button" onClick={() => setTab('library')} className={cn('px-3 py-1.5 rounded-md text-xs font-medium', tab === 'library' ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-500')}>انتخاب از کتابخانه</button>
            <button type="button" onClick={() => setTab('upload')} className={cn('px-3 py-1.5 rounded-md text-xs font-medium', tab === 'upload' ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-500')}>آپلود جدید</button>
          </div>
          <button type="button" onClick={onClose} aria-label="بستن" className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'library' && (
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <div className="relative flex-1 min-w-[160px]">
                <Search size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجوی نام فایل..." className="w-full pr-8 pl-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
              </div>
              <select value={type} onChange={(e) => setType(e.target.value as TypeFilter)} className="px-2 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800" aria-label="فیلتر نوع">
                <option value="all">همه</option><option value="image">تصویر</option><option value="video">ویدیو</option>
              </select>
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="px-2 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800" aria-label="مرتب‌سازی">
                <option value="newest">جدیدترین</option><option value="oldest">قدیمی‌ترین</option><option value="largest">بزرگ‌ترین حجم</option><option value="name">نام</option>
              </select>
            </div>
          )}

          {tab === 'upload' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const fs = e.dataTransfer.files; if (fs && fs.length > 0) void handleUploadBatch(fs); }}
              onClick={() => !uploading && fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-6 text-center cursor-pointer hover:border-indigo-400 flex flex-col items-center justify-center gap-2"
            >
              <input ref={fileInputRef} type="file" multiple accept={allowVideo ? 'image/*,.mp4,.webm,video/mp4,video/webm' : 'image/jpeg,image/png,image/webp,image/avif,image/gif'} className="hidden" onChange={(e) => { const fs = e.target.files; if (fs && fs.length > 0) void handleUploadBatch(fs); }} />
              {uploading ? <Loader2 size={18} className="animate-spin text-indigo-500" /> : <Upload size={18} className="text-slate-400" />}
              <p className="text-sm text-slate-600 dark:text-slate-300">فایل را اینجا رها کنید یا کلیک کنید</p>
              <p className="text-[11px] text-slate-400">چند فایل همزمان مجاز است · تصویر تا ۵MB · ویدیو تا ۱۰۰MB · SVG رد می‌شود</p>
            </div>
          )}

          {uploadItems.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {uploadItems.map((it, i) => (
                <li key={`${it.name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs">
                  {it.status === 'uploading' ? <Loader2 size={13} className="animate-spin text-indigo-500 shrink-0" />
                    : it.status === 'done' ? <Check size={13} className="text-emerald-500 shrink-0" />
                    : it.status === 'error' ? <X size={13} className="text-rose-500 shrink-0" />
                    : <span className="w-3.5 shrink-0" />}
                  <span className="flex-1 truncate text-slate-600 dark:text-slate-300" title={it.name}>{it.name}</span>
                  <span className={it.status === 'error' ? 'text-rose-500 shrink-0' : 'text-slate-400 shrink-0'}>
                    {it.status === 'queued' ? 'در صف' : it.status === 'uploading' ? 'در حال آپلود…' : it.status === 'done' ? 'انجام شد' : (it.error || 'خطا')}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {libError && <div role="alert" className="flex items-center gap-2 px-3 py-2 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700 mb-3"><ImageOff size={14} /> {libError}</div>}
          {deleteMsg && !libError && <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-100 rounded-lg text-xs text-amber-700 mb-3">{deleteMsg}</div>}

          {tab === 'library' && (
            loading ? (
              <div className="flex items-center justify-center py-16 text-slate-400"><Loader2 size={20} className="animate-spin ml-2" /> در حال بارگذاری...</div>
            ) : files.length === 0 ? (
              <div className="py-16 text-center text-slate-400">هنوز فایلی آپلود نکرده‌اید — از تب «آپلود جدید» شروع کنید.</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {files.map((f) => (
                  <LibCard key={f.id} file={f} multiple={multiple} selected={selectedIds.includes(f.id)} onToggle={() => toggleSelect(f)} onPreview={() => setLightbox(f)} onDelete={(e) => handleDelete(f, e)} />
                ))}
              </div>
            )
          )}
        </div>

        {/* footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs text-slate-400">{files.length > 0 ? `${files.length} از ${total}` : ''}{multiple && selectedIds.length > 0 ? ` · ${selectedIds.length} مورد انتخاب شده` : ''}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => void loadFiles(page - 1)} className="px-3 py-1.5 rounded-lg text-xs bg-slate-100 text-slate-600 disabled:opacity-40">قبلی</button>
            <span className="text-[11px] text-slate-400">صفحهٔ {page}</span>
            <button type="button" disabled={files.length < PAGE_SIZE || loading} onClick={() => void loadFiles(page + 1)} className="px-3 py-1.5 rounded-lg text-xs bg-slate-100 text-slate-600 disabled:opacity-40">بعدی</button>
            <button type="button" onClick={onClose} className="px-4 py-1.5 rounded-lg text-xs text-slate-500 hover:bg-slate-100">انصراف</button>
            {multiple ? (
              <button type="button" onClick={confirmSelection} disabled={selectedIds.length === 0} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white disabled:opacity-40">افزودن ({selectedIds.length})</button>
            ) : (
              <button type="button" onClick={confirmSelection} disabled={selectedIds.length === 0} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white disabled:opacity-40">انتخاب</button>
            )}
          </div>
        </div>
      </div>

      {lightbox && <MediaLightbox file={lightbox} onClose={() => setLightbox(null)} onChange={(dir) => {
        const idx = files.findIndex((f) => f.id === lightbox.id);
        const next = files[idx + dir];
        if (next) setLightbox(next);
      }} />}
    </div>,
    document.body
  );
}

function LibCard({ file, multiple, selected, onToggle, onPreview, onDelete }: {
  file: MediaFileEntry; multiple: boolean; selected: boolean;
  onToggle: () => void; onPreview: () => void; onDelete: (e: React.MouseEvent) => void;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <div
      role="button" tabIndex={0} aria-pressed={selected} aria-label={`انتخاب ${file.name}`}
      onClick={onToggle}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
      className={cn('relative group rounded-xl overflow-hidden border-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50', selected ? 'border-indigo-500' : 'border-transparent hover:border-slate-300')}
    >
      <div className="relative aspect-square bg-slate-100 dark:bg-slate-800">
        {file.type === 'image' && !broken ? (
          <img src={displayMediaUrl(file.url)} alt={file.name} className="w-full h-full object-cover" loading="lazy" decoding="async" onError={() => setBroken(true)} />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-slate-400 p-1" title={`URL: ${file.url}`}>
            <ImageOff size={16} /><span className="text-[9px] leading-tight text-center line-clamp-2 break-all">{file.name}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); onPreview(); }} aria-label="پیش‌نمایش" className="w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white/40"><ZoomIn size={16} /></button>
          <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(e); }} aria-label="حذف" className="w-8 h-8 rounded-full bg-black/40 text-rose-300 flex items-center justify-center hover:bg-rose-600 hover:text-white"><Trash2 size={15} /></button>
        </div>
        {selected && <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center"><Check size={12} /></div>}
      </div>
      <div className="px-1.5 py-1">
        <p className="text-[10px] text-slate-500 truncate" title={file.name}>{file.name}</p>
        <p className="text-[9px] text-slate-400">{fmtSize(file.size)}</p>
      </div>
    </div>
  );
}

function MediaLightbox({ file, onClose, onChange }: { file: MediaFileEntry; onClose: () => void; onChange: (dir: -1 | 1) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onChange(1); // RTL
      if (e.key === 'ArrowRight') onChange(-1);
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, onChange]);
  return (
    <div className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center" role="dialog" aria-modal="true" aria-label={`پیش‌نمایش ${file.name}`} onClick={onClose}>
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <button type="button" onClick={onClose} aria-label="بستن" className="absolute top-4 left-4 z-10 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"><X size={18} /></button>
      <button type="button" onClick={(e) => { e.stopPropagation(); onChange(-1); }} aria-label="قبلی" className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"><ChevronRight size={18} /></button>
      <button type="button" onClick={(e) => { e.stopPropagation(); onChange(1); }} aria-label="بعدی" className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"><ChevronLeft size={18} /></button>
      <div className="relative max-w-[85vw] max-h-[80vh] flex flex-col items-center gap-3 p-2" onClick={(e) => e.stopPropagation()}>
        {file.type === 'image'
          ? <img src={displayMediaUrl(file.url)} alt={file.name} className="max-w-full max-h-[65vh] object-contain rounded-lg" />
          : <div className="flex items-center gap-2 text-white/60"><Film size={20} /> {file.name}</div>}
        <div className="text-center text-white/90 text-xs space-y-1">
          <p className="font-semibold truncate max-w-[80vw]">{file.name}</p>
          <p>{fmtSize(file.size)} · {file.createdAt ? new Date(file.createdAt).toLocaleDateString('fa-IR') : ''}</p>
          <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(file.url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } }} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 text-white text-xs hover:bg-white/25 mt-1">
            {copied ? <><Check size={13} /> کپی شد</> : <><Copy size={13} /> کپی URL</>}
          </button>
        </div>
      </div>
    </div>
  );
}
