/**
 * G61-S4c-B2e-8b — quick-modal «ساخت برند جدید» dialog.
 *
 * Uses the SAME shared form + SAME API as /brands (BrandFormFields + createBrand)
 * — no fork. Keyboard (identical rules to the supplier dialog, 8a):
 *   • Esc        → closes ONLY this dialog (window-capture beats the modal shell).
 *   • Ctrl+Enter → saves the brand only (never submits the product form).
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Plus, X } from 'lucide-react';
import { createBrand, type AdminBrand } from '@/lib/medusa-client';
import {
  brandSlugValid,
  EMPTY_BRAND_VALUES,
  BrandFormFields,
  type BrandFormValues,
} from '@/components/brands/BrandFormFields';

export function QuickBrandDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (b: AdminBrand) => void;
}) {
  const [values, setValues] = useState<BrandFormValues>({ ...EMPTY_BRAND_VALUES });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof BrandFormValues>(k: K, v: BrandFormValues[K]) =>
    setValues((prev) => ({ ...prev, [k]: v }));

  const submit = async () => {
    if (saving) return;
    const trimmedName = values.name.trim();
    if (!trimmedName) { setError('نام برند الزامی است'); return; }
    const trimmedSlug = values.slug.trim();
    if (trimmedSlug && !brandSlugValid(trimmedSlug)) {
      setError('slug فقط می‌تواند شامل حروف انگلیسی کوچک، اعداد و خط تیره (-) باشد.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await createBrand({
        name: trimmedName,
        description: values.description.trim() || null,
        logo_url: values.logoUrl.trim() || null,
        slug: trimmedSlug || null,
        is_active: values.isActive,
        sort_order: Math.max(0, Math.floor(Number(values.sortOrder) || 0)),
      });
      onCreated(created);
    } catch (e: any) {
      setError(e?.message || 'خطا در ساخت برند');
      setSaving(false);
    }
  };

  // Same window-capture keyboard contract as QuickSupplierDialog (8a).
  const submitRef = useRef(submit);
  submitRef.current = submit;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        void submitRef.current();
        return;
      }
      if (e.altKey) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" dir="rtl" onClick={() => { if (!saving) onClose(); }}>
      <div
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="ساخت برند جدید"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-indigo-50 flex items-center justify-center">
              <Plus className="w-4 h-4 text-indigo-600" />
            </div>
            <h3 className="truncate text-sm font-semibold text-slate-800">ساخت برند جدید</h3>
          </div>
          <button type="button" onClick={() => { if (!saving) onClose(); }} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" aria-label="بستن">
            <X className="w-4 h-4" />
          </button>
        </div>

        <BrandFormFields values={values} set={set} error={error} compact />

        <button
          type="button"
          onClick={() => void submit()}
          disabled={saving || !values.name.trim()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          ساخت برند
          <span className="opacity-70">(Ctrl+Enter)</span>
        </button>
      </div>
    </div>,
    document.body
  );
}