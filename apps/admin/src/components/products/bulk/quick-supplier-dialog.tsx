/**
 * G61-S4c-B2e-8a — quick-modal «افزودن تامین‌کننده» dialog.
 *
 * Uses the SAME shared form + SAME API as /suppliers (SupplierFormFields +
 * createSupplier) — no fork. Keyboard:
 *   • Esc        → closes ONLY this dialog (window-capture fires before the
 *                  modal shell's document listeners, so the main modal stays).
 *   • Ctrl+Enter → saves the supplier only (never submits the product form).
 * Both are swallowed at window level so the quick-modal keyboard core is inert
 * while the dialog is open.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Plus, X } from 'lucide-react';
import { createSupplier, type SupplierRow } from '@/lib/suppliers-api';
import {
  supplierFormSchema,
  EMPTY_SUPPLIER_VALUES,
  SupplierFormFields,
  type SupplierFormValues,
} from '@/components/suppliers/SupplierFormFields';

export function QuickSupplierDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (s: SupplierRow) => void;
}) {
  const [values, setValues] = useState<SupplierFormValues>({ ...EMPTY_SUPPLIER_VALUES });
  const [errors, setErrors] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof SupplierFormValues>(k: K, v: SupplierFormValues[K]) =>
    setValues((prev) => ({ ...prev, [k]: v }));

  const submit = async () => {
    if (saving) return;
    const parsed = supplierFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.message));
      return;
    }
    setErrors([]);
    setError(null);
    setSaving(true);
    try {
      const res = await createSupplier({
        name: parsed.data.name.trim(),
        phone: parsed.data.phone?.trim() || null,
        address: parsed.data.address?.trim() || null,
        notes: parsed.data.notes?.trim() || null,
        is_active: parsed.data.is_active,
      });
      onCreated(res.supplier);
    } catch (e: any) {
      setError(e?.message || 'خطا در ذخیرهٔ تامین‌کننده');
      setSaving(false);
    }
  };

  // Keyboard: window-capture (fires before ANY document-level listener of the
  // modal shell / keyboard core). Esc = close dialog only; Ctrl+Enter = submit
  // supplier only; Alt keeps the modal's tab core inert while this is open.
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
        aria-label="افزودن تامین‌کننده"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-indigo-50 flex items-center justify-center">
              <Plus className="w-4 h-4 text-indigo-600" />
            </div>
            <h3 className="truncate text-sm font-semibold text-slate-800">افزودن تامین‌کننده</h3>
          </div>
          <button type="button" onClick={() => { if (!saving) onClose(); }} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" aria-label="بستن">
            <X className="w-4 h-4" />
          </button>
        </div>

        <SupplierFormFields values={values} set={set} errors={errors} error={error} compact />

        <button
          type="button"
          onClick={() => void submit()}
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          افزودن تامین‌کننده
          <span className="opacity-70">(Ctrl+Enter)</span>
        </button>
      </div>
    </div>,
    document.body
  );
}