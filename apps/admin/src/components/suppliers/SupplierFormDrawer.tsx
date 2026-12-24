import React, { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Drawer } from './drawer'
import { createSupplier, updateSupplier, type SupplierRow } from '@/lib/suppliers-api'
import {
  supplierFormSchema,
  EMPTY_SUPPLIER_VALUES,
  SupplierFormFields,
  type SupplierFormValues,
} from './SupplierFormFields'

interface Props {
  supplier: SupplierRow | null
  onClose: () => void
  onSaved: (s: SupplierRow) => void
}

/** G60-B — create / edit supplier drawer (zod-validated, pending/error states). */
export function SupplierFormDrawer({ supplier, onClose, onSaved }: Props) {
  const [values, setValues] = useState<SupplierFormValues>(
    supplier
      ? {
          name: supplier.name,
          phone: supplier.phone ?? '',
          address: supplier.address ?? '',
          notes: supplier.notes ?? '',
          is_active: supplier.is_active,
        }
      : EMPTY_SUPPLIER_VALUES
  )
  const [errors, setErrors] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof SupplierFormValues>(k: K, v: SupplierFormValues[K]) =>
    setValues((prev) => ({ ...prev, [k]: v }))

  const submit = async () => {
    const parsed = supplierFormSchema.safeParse(values)
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.message))
      return
    }
    setErrors([])
    setError(null)
    setSaving(true)
    try {
      const payload = {
        name: parsed.data.name.trim(),
        phone: parsed.data.phone?.trim() || null,
        address: parsed.data.address?.trim() || null,
        notes: parsed.data.notes?.trim() || null,
        is_active: parsed.data.is_active,
      }
      const res = supplier
        ? await updateSupplier(supplier.id, payload)
        : await createSupplier(payload)
      onSaved(res.supplier)
    } catch (e: any) {
      setError(e?.message || 'خطا در ذخیرهٔ تامین‌کننده')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      title={supplier ? 'ویرایش تامین‌کننده' : 'افزودن تامین‌کننده'}
      subtitle={supplier ? supplier.name : 'نام الزامی است؛ بقیهٔ فیلدها اختیاری‌اند'}
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={() => void submit()}
          disabled={saving}
          className="w-full inline-flex justify-center items-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {supplier ? 'ذخیرهٔ تغییرات' : 'افزودن تامین‌کننده'}
        </button>
      }
    >
      <div className="space-y-4">
        <SupplierFormFields values={values} set={set} errors={errors} error={error} />
      </div>
    </Drawer>
  )
}
