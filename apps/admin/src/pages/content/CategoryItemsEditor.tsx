import React, { useEffect, useState } from 'react';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  ChevronDown,
  ChevronUp,
  Plus,
  Loader2,
  Save,
  Send,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaField } from '@/components/shared/MediaField';
import { MediaThumb } from '@/components/shared/MediaThumb';
import type { CategoryListOption } from '@/lib/medusa-client';

const inp = (err?: boolean) =>
  cn(
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );

export interface CategoryItemEditor {
  id: string
  categoryId: string
  title: string
  image: { url: string; alt: string; mobileUrl?: string }
  isActive?: boolean
}

interface Props {
  items: CategoryItemEditor[]
  options: CategoryListOption[]
  openIds: string[]
  onToggle: (id: string) => void
  scrollRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>
  dirty: boolean
  status: string
  saving: boolean
  publishing: boolean
  canPublish: boolean
  onUpdateItem: (id: string, patch: Partial<CategoryItemEditor>) => void
  onUpdateImage: (id: string, patch: Partial<CategoryItemEditor['image']>) => void
  onAdd: () => void
  onDuplicate: (id: string) => void
  onRemove: (id: string) => void
  onMove: (id: string, dir: -1 | 1) => void
  onSave: () => void
  onPublish: () => void
}

function MobileField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  // G35-Fix3 — راهنمای جداگانه برای تصویر موبایل (کاروسل مربع ۶۰۰×۶۰۰) از
  // media-specs.ts می‌آید؛ رو‌شنایی fallback هم در متن اسپک هست.
  if (value) {
    return <MediaField label="تصویر موبایل (اختیاری)" compact value={value} onChange={onChange} specKey="category-featured-grid-mobile" />;
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700">
        <Plus size={13} /> افزودن تصویر موبایل
      </button>
    );
  }
  return <MediaField label="تصویر موبایل (اختیاری)" compact value="" onChange={onChange} specKey="category-featured-grid-mobile" />;
}

function ItemCard({ item, index, ...p }: {
  item: CategoryItemEditor
  index: number
  items: CategoryItemEditor[]
  options: CategoryListOption[]
  openIds: string[]
  onToggle: (id: string) => void
  scrollRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>
  dirty: boolean
  status: string
  saving: boolean
  publishing: boolean
  canPublish: boolean
  onUpdateItem: (id: string, patch: Partial<CategoryItemEditor>) => void
  onUpdateImage: (id: string, patch: Partial<CategoryItemEditor['image']>) => void
  onDuplicate: (id: string) => void
  onRemove: (id: string) => void
  onMove: (id: string, dir: -1 | 1) => void
  onSave: () => void
  onPublish: () => void
}) {
  const isOpen = p.openIds.includes(item.id);
  const opt = p.options.find((o) => o.id === item.categoryId);
  const displayName = item.title || opt?.name || 'دسته‌ای بدون نام';
  // G35-Fix — کارت #۱ در «دسته‌بندی محصولات» سایت به‌صورت پرترهٔ ۲۲۰×۳۰۰ رندر
  // می‌شود و بقیهٔ کارت‌ها افقی با ارتفاع ثابت (۱۴۵ دسکتاپ / ۱۳۰ موبایل).
  const isHeroCard = index === 0;
  // G35 — اگر عکس (فعلاً) لود نشود، placeholder روشن نشان بده، نه کادر مشکی.
  const [previewBroken, setPreviewBroken] = useState(false);
  useEffect(() => { setPreviewBroken(false); }, [item.image?.url]);

  return (
    <div ref={(el) => { p.scrollRefs.current[item.id] = el; }} className="bg-white">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className="text-slate-300 flex-shrink-0"><GripVertical size={16} /></span>
        <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-500 text-xs font-bold flex items-center justify-center flex-shrink-0">{index + 1}</span>
        <button
          type="button"
          onClick={() => p.onToggle(item.id)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left"
          aria-expanded={isOpen}
        >
          <div className="w-11 h-8 rounded-md bg-slate-100 flex-shrink-0 overflow-hidden">
            <MediaThumb url={item.image?.url} alt={item.image?.alt} />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-semibold text-slate-700 block truncate">{displayName}</span>
            {opt && <span className="text-[10px] text-slate-400 block truncate">{opt.name}</span>}
          </div>
        </button>
        <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0', item.isActive === false ? 'bg-slate-100 text-slate-400' : 'bg-emerald-100 text-emerald-700')}>
          {item.isActive === false ? 'غیرفعال' : 'فعال'}
        </span>
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button type="button" onClick={(e) => { e.stopPropagation(); p.onMove(item.id, -1); }} disabled={index === 0} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30" title="انتقال به بالا" aria-label="انتقال به بالا"><ArrowUp size={14} /></button>
          <button type="button" onClick={(e) => { e.stopPropagation(); p.onMove(item.id, 1); }} disabled={index === p.items.length - 1} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30" title="انتقال به پایین" aria-label="انتقال به پایین"><ArrowDown size={14} /></button>
          <button type="button" onClick={(e) => { e.stopPropagation(); p.onDuplicate(item.id); }} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100" title="تکرار دسته" aria-label="تکرار دسته"><Copy size={14} /></button>
          <button type="button" onClick={(e) => { e.stopPropagation(); if (p.items.length <= 1) { window.alert('حداقل یک دسته باید باقی بماند'); return; } p.onRemove(item.id); }} className="p-1.5 rounded-md text-rose-400 hover:text-rose-600 hover:bg-rose-50" title="حذف دسته" aria-label="حذف دسته"><Trash2 size={14} /></button>
        </div>
        <button
          type="button"
          onClick={() => p.onToggle(item.id)}
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 flex-shrink-0"
          aria-label={isOpen ? 'بستن' : 'بازکردن'}
        >
          {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {isOpen && (
        <div className="px-5 pb-5 space-y-4">
          {/* پیش‌نمایش زندهٔ همین کارت — G35-Fix: دقیقاً ابعاد واقعی سایت؛ کارت #۱
              پرترهٔ ۲۲۰×۳۰۰ و بقیه افقی (۲۲۰×۱۱۰ ≈ نسبت ۲:۱).
              G35-Fix2 — فیت هم مثل سایت: کارت شاخص `contain` (نسبتش match است) و
              کارت‌های گرید `cover` (کل باکس پر می‌شود، بدون نوار خاکستری). */}
          <div className={cn('relative max-w-full rounded-xl overflow-hidden bg-slate-100', isHeroCard ? 'w-[220px] h-[300px]' : 'w-[220px] h-[110px]')}>
            {item.image?.url && !previewBroken ? (
              <img
                src={item.image.url}
                alt={displayName}
                className={cn('absolute inset-0 w-full h-full', isHeroCard ? 'object-contain' : 'object-cover object-center')}
                onError={() => setPreviewBroken(true)}
              />
            ) : (
              <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#243b63] via-[#1a2744] to-[#f47b20]/70" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
            <div className="relative p-3">
              <p className="text-sm font-bold text-white">{displayName}</p>
              {opt && <p className="text-[10px] text-white/80 mt-0.5">لینک: /categories/{opt.handle || '—'}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">دسته (از کاتالوگ)</label>
              <select className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:border-indigo-400 focus:ring-indigo-500/20" value={item.categoryId} onChange={(e) => p.onUpdateItem(item.id, { categoryId: e.target.value })}>
                <option value="">انتخاب دسته...</option>
                {p.options.map((o) => (<option key={o.id} value={o.id}>{o.name}</option>))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">عنوان نمایشی (اختیاری)</label>
              <input className={inp()} value={item.title} onChange={(e) => p.onUpdateItem(item.id, { title: e.target.value })} placeholder="اگر خالی باشد، نام دسته نمایش داده می‌شود" />
            </div>
          </div>

          {/* G35-Fix — راهنمای سایز از media-specs.ts می‌آید و بر اساس موقعیت کارت
              فرق می‌کند: کارت #۱ پرترهٔ ۴۴۰×۶۰۰ (۱۱:۱۵) و بقیه افقی ۵۸۰×۲۹۰ (۲:۱). */}
          <MediaField
            label="تصویر دسکتاپ"
            required
            compact
            value={item.image?.url || ''}
            onChange={(url) => p.onUpdateImage(item.id, { url })}
            specKey={isHeroCard ? 'category-featured-hero' : 'category-featured-grid'}
            previewFit={isHeroCard ? 'contain' : 'cover'}
            altValue={item.image?.alt || ''}
            onAltChange={(alt) => p.onUpdateImage(item.id, { alt })}
          />
          <div><MobileField value={item.image?.mobileUrl || ''} onChange={(mobileUrl) => p.onUpdateImage(item.id, { mobileUrl })} /></div>

          <button
            type="button"
            role="switch"
            aria-checked={item.isActive !== false}
            onClick={() => p.onUpdateItem(item.id, { isActive: item.isActive === false })}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
          >
            <span className={cn('w-9 h-5 rounded-full relative transition-colors', item.isActive === false ? 'bg-slate-300' : 'bg-emerald-500')}>
              <span className={cn('absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all', item.isActive === false ? 'right-0.5' : 'right-[18px]')} />
            </span>
            {item.isActive === false ? 'دسته غیرفعال است' : 'دسته فعال است'}
          </button>
        </div>
      )}
    </div>
  );
}

export function CategoryItemsEditor(p: Props) {
  return (
    <div className="divide-y divide-slate-100">
      {p.items.map((item, index) => (
        <ItemCard key={item.id} item={item} index={index} items={p.items} options={p.options} openIds={p.openIds} onToggle={p.onToggle} scrollRefs={p.scrollRefs} dirty={p.dirty} status={p.status} saving={p.saving} publishing={p.publishing} canPublish={p.canPublish} onUpdateItem={p.onUpdateItem} onUpdateImage={p.onUpdateImage} onDuplicate={p.onDuplicate} onRemove={p.onRemove} onMove={p.onMove} onSave={p.onSave} onPublish={p.onPublish} />
      ))}

      {p.items.length === 0 && (
        <div className="p-8 text-center">
          <p className="text-sm text-slate-400 mb-3">هنوز دسته‌ای انتخاب نشده — قبل از انتشار حداقل یک دستهٔ فعال لازم است.</p>
          <button type="button" onClick={p.onAdd} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"><Plus size={15} /> افزودن دسته</button>
        </div>
      )}
    </div>
  );
}
