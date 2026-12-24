import React, { useEffect, useRef, useState } from 'react';
import { Search, Plus, X, Check, Loader2, AlertCircle, Palette } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  listAttributes,
  type ProductAttribute,
  type ProductAttributeValue,
} from '@/lib/attributes-api';
import { QuickCreateAttributeModal } from '../../products/QuickCreateAttributeModal';

/**
 * One option row in the "تعریف گزینهها" section of the variants tab.
 *
 * Replaces the two free-text inputs (title / values) with:
 *  - a searchable + creatable Combobox for the option TITLE (fed from global attributes)
 *  - a multi-select chip picker for the option VALUES (color circle for display_type === "color")
 *  - quick-create buttons to create a new attribute / new value inline
 *
 * The option is stored in the form as { title, values_text, attribute_id?, display_type? }.
 *  - For an attribute-backed option: values_text = comma-joined selected value LABELS,
 *    attribute_id + display_type are stored for building metadata.attribute_map on save.
 *  - For a free (manually typed) option: attribute_id absent → prior comma-text behavior kept.
 *
 * Critical: variant.options stores the LABEL (e.g. "قرمز"), never the hex/id — matching
 * against variants in the storefront relies on that. hex only lives in metadata.attribute_map.
 */

export interface OptionRowValue {
  title: string;
  values_text: string;
  attribute_id?: string;
  display_type?: string;
}

interface AttributeOptionPickerProps {
  value: OptionRowValue;
  onChange: (next: OptionRowValue) => void;
  onRemove: () => void;
}

export function AttributeOptionPicker({ value, onChange, onRemove }: AttributeOptionPickerProps) {
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
  const [loadingAttrs, setLoadingAttrs] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [showQuick, setShowQuick] = useState(false);
  const [quickMode, setQuickMode] = useState<'attribute' | 'value'>('attribute');
  const rootRef = useRef<HTMLDivElement>(null);

  // Determine the bound attribute (if any) for the current option title
  const boundAttr =
    value.attribute_id
      ? attributes.find(a => a.id === value.attribute_id) || null
      : attributes.find(a => a.name === value.title) || null;

  // Current selected value labels (chips)
  const selectedLabels = (value.values_text || '')
    .split(/[,،]/)
    .map(v => v.trim())
    .filter(Boolean);

  // Fetch attributes once
  useEffect(() => {
    (async () => {
      try {
        setLoadingAttrs(true);
        const res = await listAttributes({ limit: 100 });
        setAttributes(res.product_attributes || []);
      } catch (e) {
        console.error('[AttributeOptionPicker] load failed', e);
      } finally {
        setLoadingAttrs(false);
      }
    })();
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const filteredAttrs = attributes.filter(a =>
    !search.trim() || a.name.toLowerCase().includes(search.trim().toLowerCase()) ||
    a.slug.toLowerCase().includes(search.trim().toLowerCase())
  );
  const exactMatch = attributes.find(a => a.name.toLowerCase() === search.trim().toLowerCase());
  const isFreeTyped = !!search.trim() && !exactMatch;

  /** Select an attribute → bind its id + display_type, reset values. */
  const selectAttribute = (attr: ProductAttribute) => {
    onChange({ title: attr.name, values_text: '', attribute_id: attr.id, display_type: attr.display_type });
    setSearch('');
    setOpen(false);
  };

  /** Keep free/typed title (no attribute binding) → preserve comma-text behavior. */
  const useAsFree = () => {
    onChange({ title: search.trim(), values_text: '', attribute_id: undefined, display_type: undefined });
    setSearch('');
    setOpen(false);
  };

  /** Toggle a value chip. */
  const toggleValue = (v: ProductAttributeValue) => {
    const next = selectedLabels.includes(v.value)
      ? selectedLabels.filter(x => x !== v.value)
      : [...selectedLabels, v.value];
    onChange({ ...value, values_text: next.join('، ') });
  };

  /** Remove a selected label. */
  const removeLabel = (label: string) => {
    const next = selectedLabels.filter(x => x !== label);
    onChange({ ...value, values_text: next.join('، ') });
  };

  /** Read a manually typed comma/chip value (free-option mode). */
  const onValuesTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (boundAttr) return; // attribute-backed → use chips only
    onChange({ ...value, values_text: e.target.value });
  };

  const handleQuickCreated = (attr: ProductAttribute, newValue?: ProductAttributeValue) => {
    setShowQuick(false);
    // Attribute was created → bind it
    if (quickMode === 'attribute') {
      onChange({ title: attr.name, values_text: '', attribute_id: attr.id, display_type: attr.display_type });
      // Make sure the new attribute is in the local list
      setAttributes(prev => (prev.some(a => a.id === attr.id) ? prev : [...prev, attr]));
      return;
    }
    // Value was added to an existing attribute → bind + auto-select it
    const target = boundAttr || attributes.find(a => a.id === value.attribute_id);
    if (target) {
      setAttributes(prev => (prev.some(a => a.id === target.id) ? prev : [...prev, target]));
      if (newValue && !selectedLabels.includes(newValue.value)) {
        onChange({ ...value, values_text: [...selectedLabels, newValue.value].join('، ') });
      }
    }
  };

  const openQuick = (mode: 'attribute' | 'value') => {
    setQuickMode(mode);
    setShowQuick(true);
  };

  return (
    <div ref={rootRef} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-2 bg-white relative">
      {/* Row: title combobox + values + remove */}
      <div className="flex flex-wrap gap-2 items-center">
        {/* ── Title combobox (creatable) ── */}
        <div className="relative flex-1 min-w-[120px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={open ? search : (value.title || '')}
            onFocus={() => { setOpen(true); setSearch(value.title || ''); }}
            onChange={e => { setSearch(e.target.value); }}
            placeholder="جستجوی ویژگی..."
            className={cn(inpBase(false), 'pr-9 text-sm')}
          />
          {open && (
            <div className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg max-h-52 overflow-auto">
              {loadingAttrs ? (
                <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />در حال دریافت...
                </div>
              ) : filteredAttrs.length === 0 && !isFreeTyped ? (
                <div className="px-3 py-2 text-xs text-slate-400">ویژگیای یافت نشد</div>
              ) : (
                <>
                  {filteredAttrs.map(attr => (
                    <button
                      key={attr.id}
                      type="button"
                      onClick={() => selectAttribute(attr)}
                      className="flex items-center gap-2 w-full px-3 py-2 text-right text-xs hover:bg-indigo-50 transition-colors"
                    >
                      <span className={cn(
                        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold',
                        attr.display_type === 'color' ? 'bg-rose-50 text-rose-600' :
                        attr.display_type === 'dropdown' ? 'bg-amber-50 text-amber-600' :
                        'bg-slate-100 text-slate-500'
                      )}>
                        <Palette className="w-2.5 h-2.5" />{attr.display_type}
                      </span>
                      <span className="text-slate-700">{attr.name}</span>
                      <span className="mr-auto text-[10px] text-slate-400 font-mono" dir="ltr">{attr.slug}</span>
                    </button>
                  ))}
                  {isFreeTyped && (
                    <button
                      type="button"
                      onClick={useAsFree}
                      className="flex items-center gap-1.5 w-full px-3 py-2 text-right text-xs text-indigo-600 hover:bg-indigo-50 transition-colors"
                    >
                      <Plus className="w-3 h-3" />«{search.trim()}» را به‌عنوان گزینه آزاد بساز
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* ── "+" quick-create attribute ── */}
        <button
          type="button"
          onClick={() => openQuick('attribute')}
          className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors flex-shrink-0"
          title="ساخت ویژگی جدید"
        >
          <Plus className="w-4 h-4" />
        </button>

        {/* ── Remove option row ── */}
        <button
          type="button"
          onClick={onRemove}
          className="p-2 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 transition-colors flex-shrink-0"
          title="حذف گزینه"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ── Values: attribute-backed chips OR free comma-text ── */}
      {boundAttr ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {(boundAttr.values || []).map(v => {
            const active = selectedLabels.includes(v.value);
            const isColor = boundAttr.display_type === 'color';
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => toggleValue(v)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border',
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50'
                )}
              >
                {isColor && v.color_hex && (
                  <span className="w-3 h-3 rounded-full border border-white/40" style={{ backgroundColor: v.color_hex }} />
                )}
                {v.value}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => openQuick('value')}
            className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-semibold px-2 py-1.5 rounded-lg hover:bg-indigo-50 transition-colors"
          >
            <Plus className="w-3 h-3" />مقدار جدید
          </button>
        </div>
      ) : (
        <input
          type="text"
          value={value.values_text || ''}
          onChange={onValuesTextChange}
          placeholder="مقادیر را با ویرگول جدا کنید (مثلاً L, M, S)"
          className={cn(inpBase(false), 'text-sm')}
        />
      )}

      {showQuick && (
        <QuickCreateAttributeModal
          existingAttributes={attributes}
          onClose={() => setShowQuick(false)}
          onCreated={handleQuickCreated}
        />
      )}
    </div>
  );
}

const inpBase = (err: boolean) => cn(
  'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
);