/**
 * G61-S4c-B2e-8a — SHARED supplier form (schema + values + fields).
 *
 * Extracted verbatim from SupplierFormDrawer so both the /suppliers drawer
 * (pixel-identical rendering) and the quick modal's compact «افزودن تامین‌کننده»
 * dialog use ONE form — no forked copy. `compact=false` reproduces the drawer's
 * exact classes; `compact=true` switches to the quick-chrome (h-8 / 13px).
 */
import { z } from 'zod';
import { cn } from '@/lib/utils';

export const supplierFormSchema = z.object({
  name: z.string().trim().min(1, 'نام تامین‌کننده الزامی است').max(200),
  phone: z.string().trim().max(50).nullable().or(z.literal('')),
  address: z.string().trim().max(500).nullable().or(z.literal('')),
  notes: z.string().trim().max(2000).nullable().or(z.literal('')),
  is_active: z.boolean(),
});

export type SupplierFormValues = z.infer<typeof supplierFormSchema>;

export const EMPTY_SUPPLIER_VALUES: SupplierFormValues = {
  name: '',
  phone: '',
  address: '',
  notes: '',
  is_active: true,
};

export interface SupplierFormFieldsProps {
  values: SupplierFormValues;
  set: <K extends keyof SupplierFormValues>(k: K, v: SupplierFormValues[K]) => void;
  errors: string[];
  error: string | null;
  /** quick dialog chrome (h-8 / text-[13px]); false = EXACT /suppliers drawer markup. */
  compact?: boolean;
}

export function SupplierFormFields({ values, set, errors, error, compact = false }: SupplierFormFieldsProps) {
  const inputCls = compact
    ? 'w-full rounded-lg border border-slate-200 bg-white px-2.5 h-8 text-[13px] outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15'
    : 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400';
  const labelCls = compact
    ? 'mb-1 block truncate text-[11px] font-medium text-slate-500'
    : 'block text-sm font-medium text-slate-700';

  return (
    <div className="space-y-4">
      {(errors.length > 0 || error) && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700 space-y-1">
          {error && <p>{error}</p>}
          {errors.map((e, i) => (
            <p key={i}>{e}</p>
          ))}
        </div>
      )}

      <div className={compact ? 'grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-2' : 'space-y-1.5'}>
        <div className="space-y-1.5">
          <label className={labelCls}>
            نام تامین‌کننده <span className="text-rose-500">*</span>
          </label>
          <input
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="مثلاً پخش آریا"
            className={inputCls}
          />
        </div>

        <div className="space-y-1.5">
          <label className={labelCls}>تلفن</label>
          <input
            dir="ltr"
            value={values.phone ?? ''}
            onChange={(e) => set('phone', e.target.value)}
            placeholder="021-00000000"
            className={inputCls}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className={labelCls}>آدرس</label>
        <input
          value={values.address ?? ''}
          onChange={(e) => set('address', e.target.value)}
          className={compact ? cn(inputCls, 'h-8') : inputCls}
        />
      </div>

      <div className="space-y-1.5">
        <label className={labelCls}>یادداشت</label>
        <textarea
          rows={compact ? 2 : 3}
          value={values.notes ?? ''}
          onChange={(e) => set('notes', e.target.value)}
          className={cn(inputCls, 'resize-none', compact && 'h-auto py-1.5')}
        />
      </div>

      <label
        className={cn(
          'flex items-center justify-between cursor-pointer rounded-xl bg-slate-50 border border-slate-100',
          compact ? 'p-2 h-8' : 'p-3'
        )}
      >
        <span className={compact ? 'text-[12px] font-medium text-slate-600' : 'text-sm font-medium text-slate-700'}>فعال</span>
        <input
          type="checkbox"
          checked={values.is_active}
          onChange={(e) => set('is_active', e.target.checked)}
          className="w-4 h-4 accent-indigo-600"
        />
      </label>
    </div>
  );
}