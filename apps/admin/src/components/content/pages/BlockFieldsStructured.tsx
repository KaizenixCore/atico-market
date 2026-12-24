import React from 'react';
import { Plus, X } from 'lucide-react';
import { MediaField } from '@/components/shared/MediaField';
import { cn } from '@/lib/utils';
import { BF, Segmented, inputCls, RepeatableList } from './block-controls';
import {
  HERO_VARIANT_LABELS, HERO_GRADIENT_LABELS, GALLERY_COLUMNS_LABELS, PER_ROW_LABELS,
  ACCORDION_STYLE_LABELS, STEPS_ORIENTATION_LABELS, COLUMNS_COUNT_LABELS,
  ICON_CHOICES, COLUMN_ITEM_TYPES, BOOLEAN_LABELS,
} from './block-palette';
import type { AdminPageBlock } from '@/types/pages';

interface StructuredProps {
  block: AdminPageBlock;
  onChange: (patch: Record<string, unknown>) => void;
}

/**
 * Field editors for the structured / repeatable page blocks (half B2).
 * All options are closed enums; every sub-object goes through the same
 * whitelisted controls (MediaField / Segmented / plain text inputs).
 */
export function StructuredFields({ block, onChange }: StructuredProps) {
  const d = (block.data || {}) as Record<string, unknown>;
  const str = (k: string) => String(d[k] ?? '');
  const arr = (k: string) => (Array.isArray(d[k]) ? d[k] : []) as Record<string, unknown>[];

  switch (block.type) {
    case 'hero': {
      const image =
        d.image && typeof d.image === 'object' ? (d.image as Record<string, unknown>) : null;
      const cta =
        d.cta && typeof d.cta === 'object' ? (d.cta as Record<string, unknown>) : null;
      const patchImage = (patch: Record<string, unknown>) => {
        const next = { ...(d.image as Record<string, unknown> | undefined), ...patch };
        onChange({ image: next });
      };
      return (
        <div className="space-y-3" data-testid="fields-hero">
          <BF label="حالت نمایش">
            <Segmented
              testidPrefix="f-hero-variant"
              options={HERO_VARIANT_LABELS}
              value={str('variant')}
              onPick={(v) => onChange({ variant: v })}
            />
          </BF>
          <BF label="گرادیان پس‌زمینه">
            <Segmented
              testidPrefix="f-hero-gradient"
              options={HERO_GRADIENT_LABELS}
              value={str('gradient')}
              onPick={(v) => onChange({ gradient: v })}
            />
          </BF>
          <BF label="عنوان اصلی">
            <input
              data-testid="f-hero-title"
              className={inputCls}
              value={str('title')}
              onChange={(e) => onChange({ title: e.target.value })}
            />
          </BF>
          <BF label="زیرعنوان">
            <textarea
              data-testid="f-hero-subtitle"
              className={cn(inputCls, 'leading-relaxed')}
              rows={2}
              value={str('subtitle')}
              onChange={(e) => onChange({ subtitle: e.target.value })}
            />
          </BF>

          {image === null ? (
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500">تصویر (اختیاری)</span>
              <button
                type="button"
                data-testid="f-hero-image-set"
                onClick={() => onChange({ image: { url: '', alt: '' } })}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
              >
                <Plus className="w-3 h-3" />افزودن تصویر
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500">تصویر (اختیاری)</span>
                <button
                  type="button"
                  data-testid="f-hero-image-unset"
                  onClick={() => onChange({ image: null })}
                  className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                >
                  <X className="w-3 h-3" />حذف تصویر
                </button>
              </div>
              <MediaField
                label="تصویر"
                value={String(image.url || '')}
                onChange={(url) => patchImage({ url })}
                altValue={String(image.alt || '')}
                onAltChange={(alt) => patchImage({ alt })}
                altRequired
              />
            </div>
          )}

          <BF label="دکمه (اختیاری)">
            {cta ? (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">متن / نشانی</span>
                  <button
                    type="button"
                    data-testid="f-hero-cta-unset"
                    onClick={() => onChange({ cta: null })}
                    className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    <X className="w-3 h-3" />حذف
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    data-testid="f-hero-cta-label"
                    className={inputCls}
                    value={String(cta.label || '')}
                    onChange={(e) => onChange({ cta: { ...cta, label: e.target.value } })}
                    placeholder="متن دکمه"
                  />
                  <input
                    data-testid="f-hero-cta-href"
                    dir="ltr"
                    className={cn(inputCls, 'font-mono text-left placeholder:text-right')}
                    value={String(cta.href || '')}
                    onChange={(e) => onChange({ cta: { ...cta, href: e.target.value } })}
                    placeholder="/store"
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-testid="f-hero-cta-set"
                onClick={() => onChange({ cta: { label: '', href: '/', newTab: false } })}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
              >
                <Plus className="w-3 h-3" />افزودن دکمه
              </button>
            )}
          </BF>
        </div>
      );
    }

    case 'gallery':
      return (
        <div className="space-y-3" data-testid="fields-gallery">
          <BF label="تعداد ستون">
            <Segmented
              testidPrefix="f-gallery-columns"
              options={GALLERY_COLUMNS_LABELS}
              value={String(d.columns ?? 3)}
              onPick={(v) => onChange({ columns: Number(v) })}
            />
          </BF>
          <BF label="نمایش بزرگ‌نمایی با کلیک">
            <Segmented
              testidPrefix="f-gallery-lightbox"
              options={BOOLEAN_LABELS}
              value={String(d.lightbox ?? false)}
              onPick={(v) => onChange({ lightbox: v === 'true' })}
            />
          </BF>
          <RepeatableList<Record<string, unknown>>
            testid="f-gallery"
            items={arr('items')}
            label="تصاویر"
            addLabel="افزودن تصویر"
            makeItem={() => ({ url: '', alt: '' })}
            onChange={(next) => onChange({ items: next })}
            renderItem={(item, _i, update) => (
              <MediaField
                label="تصویر"
                value={String(item?.url || '')}
                onChange={(url) => update({ url })}
                altValue={String(item?.alt || '')}
                onAltChange={(alt) => update({ alt })}
                altRequired
              />
            )}
          />
        </div>
      );

    case 'accordion':
      return (
        <div className="space-y-3" data-testid="fields-accordion">
          <BF label="سبک ظاهر">
            <Segmented
              testidPrefix="f-accordion-style"
              options={ACCORDION_STYLE_LABELS}
              value={str('style')}
              onPick={(v) => onChange({ style: v })}
            />
          </BF>
          <RepeatableList<Record<string, unknown>>
            testid="f-accordion"
            items={arr('items')}
            label="پرسش‌ها"
            addLabel="افزودن پرسش"
            makeItem={() => ({ question: '', answer: '' })}
            onChange={(next) => onChange({ items: next })}
            renderItem={(item, _i, update) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  data-testid="f-accordion-q"
                  className={inputCls}
                  value={String(item?.question || '')}
                  onChange={(e) => update({ question: e.target.value })}
                  placeholder="پرسش"
                />
                <textarea
                  data-testid="f-accordion-a"
                  className={cn(inputCls, 'leading-relaxed')}
                  rows={2}
                  value={String(item?.answer || '')}
                  onChange={(e) => update({ answer: e.target.value })}
                  placeholder="پاسخ"
                />
              </div>
            )}
          />
        </div>
      );

    case 'stats':
      return (
        <div className="space-y-3" data-testid="fields-stats">
          <BF label="تعداد در هر ردیف">
            <Segmented
              testidPrefix="f-stats-perrow"
              options={PER_ROW_LABELS}
              value={String(d.perRow ?? 4)}
              onPick={(v) => onChange({ perRow: Number(v) })}
            />
          </BF>
          <RepeatableList<Record<string, unknown>>
            testid="f-stats"
            items={arr('items')}
            label="اعداد"
            addLabel="افزودن عدد"
            makeItem={() => ({ number: '', label: '' })}
            onChange={(next) => onChange({ items: next })}
            renderItem={(item, _i, update) => (
              <div className="grid grid-cols-2 gap-2">
                <input
                  data-testid="f-stats-number"
                  className={inputCls}
                  value={String(item?.number || '')}
                  onChange={(e) => update({ number: e.target.value })}
                  placeholder="مثلاً: ۱۲۴"
                />
                <input
                  data-testid="f-stats-label"
                  className={inputCls}
                  value={String(item?.label || '')}
                  onChange={(e) => update({ label: e.target.value })}
                  placeholder="برچسب"
                />
              </div>
            )}
          />
        </div>
      );

    case 'steps':
      return (
        <div className="space-y-3" data-testid="fields-steps">
          <BF label="جهت">
            <Segmented
              testidPrefix="f-steps-orientation"
              options={STEPS_ORIENTATION_LABELS}
              value={str('orientation')}
              onPick={(v) => onChange({ orientation: v })}
            />
          </BF>
          <RepeatableList<Record<string, unknown>>
            testid="f-steps"
            items={arr('items')}
            label="مراحل"
            addLabel="افزودن مرحله"
            makeItem={() => ({ title: '', text: '' })}
            onChange={(next) => onChange({ items: next })}
            renderItem={(item, _i, update) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  data-testid="f-steps-title"
                  className={inputCls}
                  value={String(item?.title || '')}
                  onChange={(e) => update({ title: e.target.value })}
                  placeholder="عنوان مرحله"
                />
                <textarea
                  data-testid="f-steps-text"
                  className={cn(inputCls, 'leading-relaxed')}
                  rows={2}
                  value={String(item?.text || '')}
                  onChange={(e) => update({ text: e.target.value })}
                  placeholder="توضیح مرحله"
                />
              </div>
            )}
          />
        </div>
);

    case 'table': {
      const splitPipe = (s: string) =>
        s.split('|').map((x) => x.trim()).filter((x) => x.length > 0);
      const parseRows = (s: string) =>
        s.split('\n').map((l) => l.trim()).filter((l) => l.length > 0).map((l) => splitPipe(l));
      const headers = (Array.isArray(d.headers) ? d.headers : []) as string[];
      const rows = (Array.isArray(d.rows) ? d.rows : []) as string[][];
      return (
        <div className="space-y-3" data-testid="fields-table">
          <BF label="سرستون‌ها (با | از هم جدا کنید)">
            <input
              data-testid="f-table-headers"
              dir="ltr"
              className={cn(inputCls, 'font-mono text-left')}
              value={headers.join(' | ')}
              onChange={(e) => onChange({ headers: splitPipe(e.target.value) })}
            />
          </BF>
          <BF label="ردیف‌ها (هر ردیف یک خط؛ خانه‌ها با | جدا)">
            <textarea
              data-testid="f-table-rows"
              dir="ltr"
              className={cn(inputCls, 'font-mono text-left leading-relaxed')}
              rows={5}
              value={rows.map((r) => r.join(' | ')).join('\n')}
              onChange={(e) => onChange({ rows: parseRows(e.target.value) })}
            />
          </BF>
          <BF label="ردیف‌های رنگی متناوب">
            <Segmented
              testidPrefix="f-table-striped"
              options={BOOLEAN_LABELS}
              value={String(d.striped ?? false)}
              onPick={(v) => onChange({ striped: v === 'true' })}
            />
          </BF>
        </div>
      );
    }

    case 'feature_cards':
      return (
        <div className="space-y-3" data-testid="fields-feature-cards">
          <BF label="تعداد در هر ردیف">
            <Segmented
              testidPrefix="f-cards-perrow"
              options={PER_ROW_LABELS}
              value={String(d.perRow ?? 3)}
              onPick={(v) => onChange({ perRow: Number(v) })}
            />
          </BF>
          <RepeatableList<Record<string, unknown>>
            testid="f-cards"
            items={arr('items')}
            label="کارت‌ها"
            addLabel="افزودن کارت"
            makeItem={() => ({ media: { kind: 'icon', name: 'truck' }, title: '', text: '', href: '' })}
            onChange={(next) => onChange({ items: next })}
            renderItem={(item, _i, update) => {
              const media =
                item?.media && typeof item.media === 'object'
                  ? (item.media as Record<string, unknown>)
                  : { kind: 'icon', name: 'truck' };
              const isImage = media.kind === 'image';
              return (
                <div className="space-y-2">
                  <Segmented
                    testidPrefix="f-cards-media-kind"
                    options={[
                      { value: 'icon', label: 'آیکون' },
                      { value: 'image', label: 'تصویر' },
                    ]}
                    value={String(media.kind ?? 'icon')}
                    onPick={(v) => {
                      const next = v === 'image'
                        ? { kind: 'image', url: '', alt: '' }
                        : { kind: 'icon', name: 'truck' };
                      update({ media: next });
                    }}
                    wrap={false}
                  />
                  {isImage ? (
                    <MediaField
                      label="تصویر"
                      value={String(media.url || '')}
                      onChange={(url) => update({ media: { ...media, url } })}
                      altValue={String(media.alt || '')}
                      onAltChange={(alt) => update({ media: { ...media, alt } })}
                      altRequired
                    />
                  ) : (
                    <Segmented
                      testidPrefix="f-cards-icon"
                      options={ICON_CHOICES}
                      value={String(media.name || 'truck')}
                      onPick={(name) => update({ media: { kind: 'icon', name } })}
                      wrap={false}
                    />
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      data-testid="f-cards-title"
                      className={inputCls}
                      value={String(item?.title || '')}
                      onChange={(e) => update({ title: e.target.value })}
                      placeholder="عنوان"
                    />
                    <textarea
                      data-testid="f-cards-text"
                      className={cn(inputCls, 'leading-relaxed')}
                      rows={2}
                      value={String(item?.text || '')}
                      onChange={(e) => update({ text: e.target.value })}
                      placeholder="متن"
                    />
                    <input
                      data-testid="f-cards-href"
                      dir="ltr"
                      className={cn(inputCls, 'font-mono text-left placeholder:text-right')}
                      value={String(item?.href || '')}
                      onChange={(e) => update({ href: e.target.value })}
                      placeholder="/store (اختیاری)"
                    />
                  </div>
                </div>
              );
            }}
          />
        </div>
      );

    case 'columns': {
      const colType = (it: Record<string, unknown>) => String(it?.type || 'rich_text');
      return (
        <div className="space-y-3" data-testid="fields-columns">
          <BF label="تعداد ستون">
            <Segmented
              testidPrefix="f-columns-count"
              options={COLUMNS_COUNT_LABELS}
              value={String(d.count ?? 2)}
              onPick={(v) => onChange({ count: Number(v) })}
            />
          </BF>
          <RepeatableList<Record<string, unknown>>
            testid="f-columns"
            items={arr('items')}
            label="ستون‌ها"
            addLabel="افزودن ستون"
            makeItem={() => ({ id: `c${Date.now()}`, type: 'rich_text', data: { text: '' } })}
            onChange={(next) => onChange({ items: next })}
            renderItem={(item, _i, update) => {
              const data = (item?.data && typeof item.data === 'object'
                ? item.data : {}) as Record<string, unknown>;
              const t = colType(item);
              const setType = (nextType: string) => {
                const dataMap: Record<string, Record<string, unknown>> = {
                  heading: { text: '', level: 2 },
                  rich_text: { text: '' },
                  image: { url: '', alt: '' },
                  cta: { label: '', href: '/', variant: 'primary', newTab: false },
                };
                update({ id: item?.id ?? `c${Date.now()}`, type: nextType, data: dataMap[nextType] ?? {} });
              };
              const setData = (patch: Record<string, unknown>) => update({ data: { ...data, ...patch } });
              return (
                <div className="space-y-2">
                  <Segmented
                    testidPrefix="f-columns-item-type"
                    options={COLUMN_ITEM_TYPES}
                    value={t}
                    onPick={setType}
                    wrap={false}
                  />
                  {(() => {
                    if (t === 'heading') {
                      return (
                        <div className="grid grid-cols-2 gap-2">
                          <input data-testid="f-columns-heading-text" className={inputCls}
                            value={String(data.text || '')} placeholder="متن عنوان"
                            onChange={(e) => setData({ text: e.target.value })} />
                          <select data-testid="f-columns-heading-level" className={inputCls}
                            value={String(data.level ?? 2)}
                            onChange={(e) => setData({ level: Number(e.target.value) })}>
                            <option value="1">سطح ۱</option>
                            <option value="2">سطح ۲</option>
                            <option value="3">سطح ۳</option>
                          </select>
                        </div>
                      );
                    }
                    if (t === 'rich_text') {
                      return (
                        <textarea data-testid="f-columns-rich-text" className={cn(inputCls, 'leading-relaxed')}
                          rows={2} value={String(data.text || '')} placeholder="متن"
                          onChange={(e) => setData({ text: e.target.value })} />
                      );
                    }
                    if (t === 'image') {
                      return (
                        <MediaField label="تصویر" value={String(data.url || '')}
                          onChange={(url) => setData({ url })}
                          altValue={String(data.alt || '')} onAltChange={(alt) => setData({ alt })} altRequired
                        />
                      );
                    }
                    return (
                      <div className="grid grid-cols-2 gap-2">
                        <input data-testid="f-columns-cta-label" className={inputCls}
                          value={String(data.label || '')} placeholder="متن دکمه"
                          onChange={(e) => setData({ label: e.target.value })} />
                        <input data-testid="f-columns-cta-href" dir="ltr" className={cn(inputCls, 'font-mono text-left')}
                          value={String(data.href || '')} placeholder="/store"
                          onChange={(e) => setData({ href: e.target.value })} />
                      </div>
                    );
                  })()}
                </div>
              );
            }}
          />
        </div>
      );
    }

    default:
      return null;
  }
}