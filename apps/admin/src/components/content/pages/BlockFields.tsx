import React from 'react';
import { MediaField } from '@/components/shared/MediaField';
import { cn } from '@/lib/utils';
import {
  HEADING_LEVEL_LABELS, IMAGE_WIDTH_LABELS, DIVIDER_STYLE_LABELS,
  DIVIDER_SPACING_LABELS, SPACER_SIZE_LABELS, CTA_VARIANT_LABELS,
  QUOTE_STYLE_LABELS, CALLOUT_TONE_LABELS, VIDEO_HOST_LABELS, BOOLEAN_LABELS,
  extractVideoId, TYPES_WITH_CONTENT_FIELDS, ICON_CHOICES,
} from './block-palette';
import type { OptionChoice } from './block-palette';
import type { AdminPageBlock } from '@/types/pages';

interface BlockContentFieldsProps {
  block: AdminPageBlock;
  /** Patch the block's `data`. */
  onChange: (patch: Record<string, unknown>) => void;
}

// BF / Segmented / inputCls now live in ./block-controls so the structured
// field editors can reuse them without a circular import.
import { BF, Segmented, inputCls, CodeEditorArea, RepeatableList } from './block-controls';
import { StructuredFields } from './BlockFieldsStructured';

/** Blocks with repeatable/structured content — edited by BlockFieldsStructured. */
const STRUCTURED_TYPES = new Set([
  'hero', 'gallery', 'feature_cards', 'accordion', 'stats', 'steps', 'columns', 'table',
]);

/**
 * Field editors for a block's OWN content (`data`), driven by the shared schema.
 *
 * Single-value blocks are handled here; the structured/repeatable ones delegate
 * to `StructuredFields`. Unknown types (e.g. `custom_html`, which is not in the
 * palette) show an explicit note pointing at the JSON escape hatch.
 *
 * SECURITY: every choice is a closed enum from block-palette (mirroring
 * @atico/content-core); free text goes into plain inputs/textarea that React
 * escapes. No HTML, no CSS, no class strings — ever.
 */
export function BlockContentFields({ block, onChange }: BlockContentFieldsProps) {
  const d = (block.data || {}) as Record<string, unknown>;
  const str = (k: string) => String(d[k] ?? '');

  if (!TYPES_WITH_CONTENT_FIELDS.includes(block.type)) {
    return (
      <p
        data-testid="fields-pending"
        className="text-[11px] text-slate-400 leading-relaxed"
      >
        این نوع بلاک ویرایشگر اختصاصی ندارد؛
        برای ویرایش آن از «ویرایش پیشرفته (JSON)» پایین همین بخش استفاده کنید.
      </p>
    );
  }

  if (STRUCTURED_TYPES.has(block.type)) {
    return <StructuredFields block={block} onChange={onChange} />;
  }

  switch (block.type) {
    // ── heading ────────────────────────────────────────────────────────────
    case 'heading':
      return (
        <div className="space-y-3" data-testid="fields-heading">
          <BF label="متن عنوان">
            <input
              data-testid="f-heading-text"
              className={inputCls}
              value={str('text')}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder="مثلاً: دربارهٔ ما"
            />
          </BF>
          <BF label="سطح عنوان">
            <Segmented
              testidPrefix="f-heading-level"
              options={HEADING_LEVEL_LABELS}
              value={String(d.level ?? 2)}
              onPick={(v) => onChange({ level: Number(v) })}
            />
          </BF>
          <BF label="چینش متن">
            <Segmented
              testidPrefix="f-heading-align"
              options={[
                { value: 'start', label: 'راست‌چین' },
                { value: 'center', label: 'وسط' },
                { value: 'end', label: 'چپ‌چین' },
              ]}
              value={String(d.align ?? 'start')}
              onPick={(v) => {
                // The storefront heading renderer reads data.align; setData()
                // mirrors it onto the shared top-level align in the same commit.
                onChange({ align: v });
              }}
            />
          </BF>
        </div>
      );

    // ── rich_text ──────────────────────────────────────────────────────────
    case 'rich_text':
      return (
        <div className="space-y-3" data-testid="fields-rich-text">
          <BF label="متن">
            <textarea
              data-testid="f-rich-text"
              className={cn(inputCls, 'leading-relaxed')}
              rows={6}
              value={str('text')}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder="متن پاراگراف را اینجا بنویسید…"
            />
          </BF>
        </div>
      );

    // ── image ──────────────────────────────────────────────────────────────
    case 'image':
      return (
        <div className="space-y-3" data-testid="fields-image">
          <MediaField
            label="تصویر"
            value={str('url')}
            onChange={(url) => onChange({ url })}
            altValue={str('alt')}
            onAltChange={(alt) => onChange({ alt })}
            altRequired
          />
          <BF label="عرض تصویر">
            <Segmented
              testidPrefix="f-image-width"
              options={IMAGE_WIDTH_LABELS}
              value={String(d.widthPreset ?? 'wide')}
              onPick={(v) => onChange({ widthPreset: v })}
            />
          </BF>
          <BF label="گوشه‌های گرد">
            <Segmented
              testidPrefix="f-image-rounded"
              options={BOOLEAN_LABELS}
              value={String(d.rounded ?? true)}
              onPick={(v) => onChange({ rounded: v === 'true' })}
            />
          </BF>
          <BF label="توضیح زیر تصویر (اختیاری)">
            <input
              data-testid="f-image-caption"
              className={inputCls}
              value={str('caption')}
              onChange={(e) => onChange({ caption: e.target.value })}
            />
          </BF>
        </div>
      );

    // ── feature_list (product-only: icon + label + text grid) ──────────────
    case 'feature_list': {
      const items = (Array.isArray(d.items) ? d.items : []) as Record<string, unknown>[];
      return (
        <div className="space-y-3" data-testid="fields-feature-list">
          <BF label="ستون‌ها در هر ردیف (دسکتاپ)">
            <Segmented
              testidPrefix="f-feature-list-perrow"
              options={[
                { value: '1', label: '۱ ستون' },
                { value: '2', label: '۲ ستون' },
              ]}
              value={String(d.perRow ?? 2)}
              onPick={(v) => onChange({ perRow: Number(v) })}
            />
          </BF>
          <RepeatableList
            items={items}
            onChange={(next) => onChange({ items: next })}
            makeItem={() => ({ icon: 'star', label: '', text: '' })}
            renderItem={(item, index, update) => (
              <div className="space-y-2">
                <BF label="آیکون">
                  <Segmented
                    testidPrefix={`f-feature-list-icon-${index}`}
                    options={ICON_CHOICES}
                    value={String(item.icon || 'star')}
                    onPick={(v) => update({ icon: v })}
                    wrap={false}
                  />
                </BF>
                <BF label="عنوان (اختیاری)">
                  <input
                    data-testid={`f-feature-list-label-${index}`}
                    className={inputCls}
                    value={String(item.label || '')}
                    onChange={(e) => update({ label: e.target.value })}
                    placeholder="مثلاً: ارسال رایگان"
                  />
                </BF>
                <BF label="متن">
                  <input
                    data-testid={`f-feature-list-text-${index}`}
                    className={inputCls}
                    value={String(item.text || '')}
                    onChange={(e) => update({ text: e.target.value })}
                    placeholder="متن کوتاه آیتم…"
                  />
                </BF>
              </div>
            )}
            label="آیتم‌های لیست"
            addLabel="افزودن آیتم"
            testid="f-feature-list-items"
          />
        </div>
      );
    }

    // ── image_text (product-only: image + prose side by side, rtl aware) ────
    case 'image_text': {
      const image =
        d.image && typeof d.image === 'object'
          ? (d.image as Record<string, unknown>)
          : null;
      const patchImage = (patch: Record<string, unknown>) => {
        const next = { ...(image as Record<string, unknown> | undefined), ...patch };
        onChange({ image: next });
      };
      return (
        <div className="space-y-3" data-testid="fields-image-text">
          {image === null ? (
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500">تصویر</span>
              <button
                type="button"
                data-testid="f-image-text-image-set"
                onClick={() => onChange({ image: { url: '', alt: '' } })}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-semibold bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors"
              >
                افزودن تصویر
              </button>
            </div>
          ) : (
            <MediaField
              label="تصویر"
              value={String(image.url || '')}
              onChange={(url) => patchImage({ url })}
              altValue={String(image.alt || '')}
              onAltChange={(alt) => patchImage({ alt })}
              altRequired
            />
          )}
          <BF label="متن">
            <textarea
              data-testid="f-image-text-text"
              className={cn(inputCls, 'leading-relaxed')}
              rows={4}
              value={str('text')}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder="متن کنار تصویر…"
            />
          </BF>
          <BF label="جابهٔ تصویر و متن در دسکتاپ">
            <Segmented
              testidPrefix="f-image-text-reverse"
              options={[
                { value: 'false', label: 'تصویر راست' },
                { value: 'true', label: 'متن راست' },
              ]}
              value={d.reverse === true ? 'true' : 'false'}
              onPick={(v) => onChange({ reverse: v === 'true' })}
            />
          </BF>
        </div>
      );
    }

    // ── cta ────────────────────────────────────────────────────────────────
    case 'cta':
      return (
        <div className="space-y-3" data-testid="fields-cta">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <BF label="متن دکمه">
              <input
                data-testid="f-cta-label"
                className={inputCls}
                value={str('label')}
                onChange={(e) => onChange({ label: e.target.value })}
                placeholder="مثلاً: مشاهدهٔ محصولات"
              />
            </BF>
            <BF label="نشانی (لینک)">
              <input
                data-testid="f-cta-href"
                dir="ltr"
                className={cn(inputCls, 'font-mono text-left placeholder:text-right')}
                value={str('href')}
                onChange={(e) => onChange({ href: e.target.value })}
                placeholder="/store"
              />
            </BF>
          </div>
          <BF label="نوع دکمه">
            <Segmented
              testidPrefix="f-cta-variant"
              options={CTA_VARIANT_LABELS}
              value={String(d.variant ?? 'primary')}
              onPick={(v) => onChange({ variant: v })}
            />
          </BF>
          <BF label="باز شدن در تب جدید">
            <Segmented
              testidPrefix="f-cta-newtab"
              options={BOOLEAN_LABELS}
              value={String(d.newTab ?? false)}
              onPick={(v) => onChange({ newTab: v === 'true' })}
            />
          </BF>
        </div>
      );

    // ── quote ──────────────────────────────────────────────────────────────
    case 'quote':
      return (
        <div className="space-y-3" data-testid="fields-quote">
          <BF label="متن نقل‌قول">
            <textarea
              data-testid="f-quote-text"
              className={cn(inputCls, 'leading-relaxed')}
              rows={3}
              value={str('text')}
              onChange={(e) => onChange({ text: e.target.value })}
            />
          </BF>
          <BF label="گوینده (اختیاری)">
            <input
              data-testid="f-quote-attribution"
              className={inputCls}
              value={str('attribution')}
              onChange={(e) => onChange({ attribution: e.target.value })}
            />
          </BF>
          <BF label="سبک نمایش">
            <Segmented
              testidPrefix="f-quote-style"
              options={QUOTE_STYLE_LABELS}
              value={String(d.style ?? 'bordered')}
              onPick={(v) => onChange({ style: v })}
            />
          </BF>
        </div>
      );

    // ── callout ────────────────────────────────────────────────────────────
    case 'callout':
      return (
        <div className="space-y-3" data-testid="fields-callout">
          <BF label="نوع پیام">
            <Segmented
              testidPrefix="f-callout-tone"
              options={CALLOUT_TONE_LABELS}
              value={String(d.tone ?? 'info')}
              onPick={(v) => onChange({ tone: v })}
            />
          </BF>
          <BF label="عنوان (اختیاری)">
            <input
              data-testid="f-callout-title"
              className={inputCls}
              value={str('title')}
              onChange={(e) => onChange({ title: e.target.value })}
            />
          </BF>
          <BF label="متن پیام">
            <textarea
              data-testid="f-callout-text"
              className={cn(inputCls, 'leading-relaxed')}
              rows={3}
              value={str('text')}
              onChange={(e) => onChange({ text: e.target.value })}
            />
          </BF>
          <BF label="نمایش آیکون">
            <Segmented
              testidPrefix="f-callout-icon"
              options={BOOLEAN_LABELS}
              value={String(d.showIcon ?? true)}
              onPick={(v) => onChange({ showIcon: v === 'true' })}
            />
          </BF>
        </div>
      );

    // ── divider ────────────────────────────────────────────────────────────
    case 'divider':
      return (
        <div className="space-y-3" data-testid="fields-divider">
          <BF label="سبک خط">
            <Segmented
              testidPrefix="f-divider-style"
              options={DIVIDER_STYLE_LABELS}
              value={String(d.style ?? 'thin')}
              onPick={(v) => onChange({ style: v })}
            />
          </BF>
          <BF label="فاصله">
            <Segmented
              testidPrefix="f-divider-spacing"
              options={DIVIDER_SPACING_LABELS}
              value={String(d.spacing ?? 'md')}
              onPick={(v) => onChange({ spacing: v })}
            />
          </BF>
        </div>
      );

    // ── spacer ─────────────────────────────────────────────────────────────
    case 'spacer':
      return (
        <div className="space-y-3" data-testid="fields-spacer">
          <BF label="اندازهٔ فاصله">
            <Segmented
              testidPrefix="f-spacer-size"
              options={SPACER_SIZE_LABELS}
              value={String(d.size ?? 'md')}
              onPick={(v) => onChange({ size: v })}
            />
          </BF>
        </div>
      );

    // ── video_embed ────────────────────────────────────────────────────────
    case 'video_embed': {
      const host = String(d.host ?? 'youtube');
      return (
        <div className="space-y-3" data-testid="fields-video">
          <BF label="سرویس ویدیو">
            <Segmented
              testidPrefix="f-video-host"
              options={VIDEO_HOST_LABELS}
              value={host}
              onPick={(v) => onChange({ host: v })}
            />
          </BF>
          <BF label="نشانی یا شناسهٔ ویدیو">
            <input
              data-testid="f-video-id"
              dir="ltr"
              className={cn(inputCls, 'font-mono text-left placeholder:text-right')}
              value={str('videoId')}
              onChange={(e) => onChange({ videoId: extractVideoId(e.target.value, host) })}
              placeholder="https://www.youtube.com/watch?v=…"
            />
          </BF>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            می‌توانید نشانی کامل ویدیو را بچسبانید؛ شناسه به‌صورت خودکار جدا می‌شود.
            فقط یوتیوب، ویمیو و آپارات پذیرفته می‌شوند و در سرور اعتبارسنجی می‌شوند.
          </p>
          <BF label="عنوان ویدیو (اختیاری)">
            <input
              data-testid="f-video-title"
              className={inputCls}
              value={str('title')}
              onChange={(e) => onChange({ title: e.target.value })}
            />
          </BF>
        </div>
      );
    }

    // ── custom_html (sandboxed code block) ─────────────────────────────────
    case 'custom_html': {
      const height = Number(d.height ?? 320);
      return (
        <div className="space-y-3" data-testid="fields-custom-html">
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800">
            این بلاک فقط داخل یک iframe سندباکس اجرا می‌شود — اسکریپت‌ها از صفحهٔ اصلی جدا هستند
            و به داده‌ها یا دامنهٔ سایت دسترسی ندارند. کد را همین‌جا به‌صورت متن بنویسید؛ اجرای آن
            در سایت فقط به‌صورت ایزوله انجام می‌شود.
          </p>
          <BF label="HTML / CSS سفارشی">
            <CodeEditorArea
              testid="f-custom-html"
              value={str('html')}
              onChange={(v) => onChange({ html: v })}
              rows={16}
              placeholder={'<div class="widget">…</div>'}
            />
          </BF>
          <div className="grid grid-cols-2 gap-3">
            <BF label="ارتفاع (پیکسل)">
              <input
                data-testid="f-custom-html-height"
                type="number"
                dir="ltr"
                min={80}
                max={1200}
                className={inputCls}
                value={String(Number.isFinite(height) ? height : 320)}
                onChange={(e) => onChange({ height: Number(e.target.value) })}
              />
            </BF>
            <BF label="عنوان (دسترس‌پذیری)">
              <input
                data-testid="f-custom-html-title"
                className={inputCls}
                value={str('title')}
                onChange={(e) => onChange({ title: e.target.value })}
              />
            </BF>
          </div>
        </div>
      );
    }

    default:
      return null;
  }
}
