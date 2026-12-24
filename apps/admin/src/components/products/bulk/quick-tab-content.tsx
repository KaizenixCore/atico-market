/**
 * G61-S4c-B2e-8e/8j/8k — quick Tab 4 «محتوا و ویژگی‌ها».
 * Same form fields/payload as the edit page (highlights, key_features
 * {label,value}, SpecValuesEditor, ProductContentBlocksField, pros/cons, FAQ).
 * 8k: ONLY the compact two-column layout changed — logic, payload and tests
 * are untouched. Rows: برجسته|کلیدی → مشخصات|قوت/ضعف → توضیح|گارانتی → FAQ.
 */
import React, { useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { AlignRight, Maximize2, Minus, Plus, ShieldCheck, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { QSection, QField, qInput } from './quick-ui';
import { sanitizeForJson } from './quick-product-core';
import { ProductContentBlocksField } from '@/components/products/ProductContentBlocksField';
import { SpecValuesEditor } from '@/components/products/SpecValuesEditor';
import {
  PRODUCT_DESCRIPTION_ALLOWLIST,
  PRODUCT_DESCRIPTION_MAX_BLOCKS,
  PRODUCT_WARRANTY_ALLOWLIST,
  PRODUCT_WARRANTY_MAX_BLOCKS,
  PRODUCT_WARRANTY_MAX_BYTES,
  PRODUCT_BLOCKS_MAX_BYTES,
} from '@atico/content-core';

export interface QuickTabContentProps {
  /** Same structured-spec wire as the edit page (reused SpecValuesEditor). */
  specValues?: any[];
  onSpecValuesChange?: (rows: any[]) => void;
}

/** Same icon set the full form's highlight rows offer. */
const HIGHLIGHT_ICONS = ['Layers', 'Users', 'Zap', 'Thermometer', 'Droplets', 'Sparkles', 'ShieldCheck', 'Clock'] as const;

export function QuickTabContent({ specValues = [], onSpecValuesChange }: QuickTabContentProps) {
  const { register, watch, setValue } = useFormContext();
  const { fields: highlightFields, append: appendHighlight, remove: removeHighlight } = useFieldArray({ name: 'highlights' });
  const { fields: keyFeatureFields, append: appendKeyFeature, remove: removeKeyFeature } = useFieldArray({ name: 'key_features' });
  const [featureInput, setFeatureInput] = useState('');
  // 8k — pure presentation: enlarges ONLY one editor (col-span-2 + taller).
  const [zoomDesc, setZoomDesc] = useState(false);
  const [zoomWar, setZoomWar] = useState(false);

  /** Every value entering the store is sanitized (primitives only). */
  const commit = (name: string, v: unknown) => setValue(name, sanitizeForJson(v), { shouldDirty: true });

  const pros = (watch('pros') as unknown[]) || [];
  const cons = (watch('cons') as unknown[]) || [];
  const faq = (watch('faq') as unknown[]) || [];

  const addFeature = () => {
    const v = featureInput.trim();
    if (!v) return;
    appendKeyFeature({ label: v, value: '' } as never);
    setFeatureInput('');
  };

  const descriptionBlocksJson = watch('description_blocks_json') || '';
  const description = watch('description') || '';
  const descriptionReactSource = watch('description_react_source') || '';
  const descriptionReactScope = watch('description_react_scope') || 'slot';
  const warrantyBlocksJson = watch('warranty_blocks_json') || '';
  const warrantyText = watch('warranty_text') || '';
  const warrantyReactSource = watch('warranty_react_source') || '';
  const warrantyReactScope = watch('warranty_react_scope') || 'slot';

  return (
    <div className="space-y-3">
      {/* Row 1 — ویژگی‌های برجسته | ویژگی‌های کلیدی */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 items-start">
        <QSection title="ویژگی‌های برجسته" icon={<Sparkles size={14} />}>
          <div className="space-y-2">
            {highlightFields.length === 0 && <p className="truncate text-xs text-slate-400">هنوز ویژگی برجسته‌ای اضافه نشده است.</p>}
            {highlightFields.map((f, idx) => (
              <div key={f.id} className="flex items-center gap-1.5">
                <select {...register(`highlights.${idx}.icon` as const)} className={cn(qInput, 'max-w-[104px] cursor-pointer')}>
                  {HIGHLIGHT_ICONS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
                </select>
                <input {...register(`highlights.${idx}.label` as const)} placeholder="توضیح کوتاه" className={qInput} />
                <button type="button" onClick={() => removeHighlight(idx)} title="حذف" className="p-1.5 text-rose-400 hover:text-rose-600">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => appendHighlight({ icon: 'Layers', label: '' } as never)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-dashed border-indigo-300 px-2 text-[11px] font-medium text-indigo-500 hover:bg-indigo-50"
            >
              <Plus className="h-3.5 w-3.5" /> افزودن
            </button>
          </div>
        </QSection>

        <QSection title="ویژگی‌های کلیدی" icon={<AlignRight size={14} />}>
          <div className="space-y-2">
            {keyFeatureFields.length === 0 && <p className="truncate text-xs text-slate-400">هنوز ویژگی‌ای اضافه نشده است.</p>}
            {keyFeatureFields.map((f, idx) => (
              <div key={f.id} className="flex items-center gap-1.5">
                <input {...register(`key_features.${idx}.label` as const)} placeholder="عنوان ویژگی" className={qInput} />
                <input {...register(`key_features.${idx}.value` as const)} placeholder="مقدار" className={qInput} />
                <button type="button" onClick={() => removeKeyFeature(idx)} title="حذف" className="p-1.5 text-rose-400 hover:text-rose-600">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                value={featureInput}
                onChange={(e) => setFeatureInput(sanitizeForJson(e.target.value) as string)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addFeature();
                  }
                }}
                placeholder="عنوان ویژگی — Enter برای افزودن"
                className={qInput}
              />
              <button
                type="button"
                onClick={addFeature}
                title="افزودن ویژگی"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-indigo-300 text-indigo-500 hover:bg-indigo-50"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </QSection>
      </div>

      {/* Row 2 — مشخصات فنی | نقاط قوت و ضعف */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 items-start">
        <QSection title="مشخصات فنی" icon={<ShieldCheck size={14} />}>
          <SpecValuesEditor initialRows={specValues} onChange={onSpecValuesChange} />
        </QSection>

        <QSection title="نقاط قوت و ضعف">
          <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <p className="truncate text-[11px] font-bold text-emerald-700">نقاط قوت</p>
                <button
                  type="button"
                  onClick={() => commit('pros', [...pros, ''])}
                  title="افزودن نقطه قوت"
                  className="inline-flex h-6 items-center gap-0.5 rounded-lg bg-emerald-50 px-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
              <div className="space-y-1.5">
                {pros.length === 0 && <p className="truncate text-xs text-slate-400">خالی</p>}
                {pros.map((_p, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <input {...register(`pros.${i}` as const)} placeholder="نقطه قوت" className={cn(qInput, 'h-7 min-h-0 px-2 text-[12px]')} />
                    <button type="button" onClick={() => commit('pros', pros.filter((_, j) => j !== i))} title="حذف" className="p-1 text-rose-400 hover:text-rose-600">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <p className="truncate text-[11px] font-bold text-rose-600">نقاط ضعف</p>
                <button
                  type="button"
                  onClick={() => commit('cons', [...cons, ''])}
                  title="افزودن نقطه ضعف"
                  className="inline-flex h-6 items-center gap-0.5 rounded-lg bg-rose-50 px-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-100"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
              <div className="space-y-1.5">
                {cons.length === 0 && <p className="truncate text-xs text-slate-400">خالی</p>}
                {cons.map((_c, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <input {...register(`cons.${i}` as const)} placeholder="نقطه ضعف" className={cn(qInput, 'h-7 min-h-0 px-2 text-[12px]')} />
                    <button type="button" onClick={() => commit('cons', cons.filter((_, j) => j !== i))} title="حذف" className="p-1 text-rose-400 hover:text-rose-600">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </QSection>
      </div>

      {/* Row 3 — توضیح بلند | گارانتی (editors capped + per-editor zoom, UI-only) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 items-start">
        <QSection
          title="توضیح بلند"
          icon={<AlignRight size={14} />}
          right={
            <button
              type="button"
              onClick={() => setZoomDesc((v) => !v)}
              title={zoomDesc ? 'بازگشت به اندازهٔ کوچک' : 'بزرگ‌نمایی'}
              className="inline-flex h-6 items-center gap-0.5 rounded-lg bg-slate-100 px-1.5 text-[11px] text-slate-600 hover:bg-slate-200"
            >
              {zoomDesc ? <Minus size={11} /> : <Maximize2 size={11} />}
            </button>
          }
          className={cn(zoomDesc && 'md:col-span-2')}
        >
          <div className={cn('rounded-lg border border-slate-100 p-1.5', zoomDesc ? 'max-h-[440px]' : 'max-h-[220px]', 'overflow-auto')}>
            <ProductContentBlocksField
              value={descriptionBlocksJson}
              onChange={(next) => commit('description_blocks_json', next)}
              simpleValue={description}
              onSimpleChange={(next) => commit('description', next)}
              allow={PRODUCT_DESCRIPTION_ALLOWLIST}
              variant="description"
              maxBlocks={PRODUCT_DESCRIPTION_MAX_BLOCKS}
              maxBytes={PRODUCT_BLOCKS_MAX_BYTES}
              label="توضیح بلند محصول را اینجا بنویسید…"
              codeValue={descriptionReactSource}
              onCodeChange={(next) => commit('description_react_source', next)}
              codeScope={descriptionReactScope}
              onCodeScopeChange={(next) => commit('description_react_scope', next)}
            />
          </div>
          <p title="حالت ساده/بلوکی/کد — ساختار بلوکی با نگاشت به metadata.description_blocks" className="mt-1 truncate text-xs text-slate-400">
            حالت ساده/بلوکی/کد — ساختار بلوکی با نگاشت به metadata.description_blocks
          </p>
        </QSection>

        <QSection
          title="گارانتی"
          icon={<ShieldCheck size={14} />}
          right={
            <button
              type="button"
              onClick={() => setZoomWar((v) => !v)}
              title={zoomWar ? 'بازگشت به اندازهٔ کوچک' : 'بزرگ‌نمایی'}
              className="inline-flex h-6 items-center gap-0.5 rounded-lg bg-slate-100 px-1.5 text-[11px] text-slate-600 hover:bg-slate-200"
            >
              {zoomWar ? <Minus size={11} /> : <Maximize2 size={11} />}
            </button>
          }
          className={cn(zoomWar && 'md:col-span-2')}
        >
          <div className={cn('rounded-lg border border-slate-100 p-1.5', zoomWar ? 'max-h-[440px]' : 'max-h-[220px]', 'overflow-auto')}>
            <ProductContentBlocksField
              value={warrantyBlocksJson}
              onChange={(next) => commit('warranty_blocks_json', next)}
              simpleValue={warrantyText}
              onSimpleChange={(next) => commit('warranty_text', next)}
              allow={PRODUCT_WARRANTY_ALLOWLIST}
              variant="compact"
              maxBlocks={PRODUCT_WARRANTY_MAX_BLOCKS}
              maxBytes={PRODUCT_WARRANTY_MAX_BYTES}
              label="مثال: ۱۸ ماه گارانتی شرکتی…"
              codeValue={warrantyReactSource}
              onCodeChange={(next) => commit('warranty_react_source', next)}
              codeScope={warrantyReactScope}
              onCodeScopeChange={(next) => commit('warranty_react_scope', next)}
            />
          </div>
          <p title="مثال: ۱۸ ماه گارانتی شرکتی — جایگزینی حالت ساده/بلوکی/کد به‌صورت خودکار" className="mt-1 truncate text-xs text-slate-400">
            مثال: ۱۸ ماه گارانتی شرکتی — جایگزینی حالت ساده/بلوکی/کد به‌صورت خودکار
          </p>
        </QSection>
      </div>

      {/* FAQ — تمام‌عرض، هر آیتم یک ردیف (سؤال | جواب | حذف) */}
      <QSection title="سؤالات متداول">
        <div className="space-y-1.5">
          {faq.length === 0 && <p className="truncate text-xs text-slate-400">هنوز سؤالی اضافه نشده است.</p>}
          {faq.map((_f, i) => (
            <div key={i} className="grid grid-cols-[1fr_2fr_auto] items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5">
              <input {...register(`faq.${i}.question` as const)} placeholder="سؤال" className={qInput} />
              <input {...register(`faq.${i}.answer` as const)} placeholder="پاسخ" className={qInput} />
              <button type="button" onClick={() => commit('faq', faq.filter((_, j) => j !== i))} title="حذف" className="p-1 text-rose-400 hover:text-rose-600">
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => commit('faq', [...faq, { question: '', answer: '' }])}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-dashed border-indigo-300 px-2 text-[11px] font-medium text-indigo-500 hover:bg-indigo-50"
          >
            <Plus className="h-3.5 w-3.5" /> افزودن سؤال
          </button>
        </div>
      </QSection>
    </div>
  );
}
