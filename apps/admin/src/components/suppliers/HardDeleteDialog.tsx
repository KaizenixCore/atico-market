import React, { useState } from 'react'
import { Loader2, TriangleAlert } from 'lucide-react'
import { deleteSupplier, type SupplierRow } from '@/lib/suppliers-api'
import { toPersianDigits } from '@/lib/format'

interface Props {
  supplier: SupplierRow | null
  onClose: () => void
  onDeleted: () => void
}

/**
 * G60-B — hard (permanent) delete confirm. The user must type the EXACT supplier
 * name. A 409 (still referenced) shows a clear reason + «Archive instead» hint.
 */
export function HardDeleteDialog({ supplier, onClose, onDeleted }: Props) {
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  if (!supplier) return null
  const matches = typed.trim() === supplier.name

  const run = async () => {
    setError(null)
    setDeleting(true)
    try {
      await deleteSupplier(supplier.id)
      onDeleted()
    } catch (e: any) {
      if (e?.status === 409) {
        const reason = e?.reason as string | undefined
        const count = Number(e?.count ?? 0)
        setError(
          reason === 'product_refs'
            ? `این تامین‌کننده در ${toPersianDigits(count)} ردیف هزینهٔ محصول استفاده شده و حذفش ممکن نیست. می‌توانید به‌جای حذف، آن را بایگانی کنید.`
            : reason === 'purchase_refs'
              ? `این تامین‌کننده ${toPersianDigits(count)} رکورد خرید دارد و حذفش ممکن نیست. می‌توانید به‌جای حذف، آن را بایگانی کنید.`
              : e?.message || 'حذف دائمی ممکن نیست'
        )
      } else {
        setError(e?.message || 'خطا در حذف تامین‌کننده')
      }
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <div dir="rtl" className="relative bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center shrink-0">
            <TriangleAlert className="w-5 h-5 text-rose-600" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">حذف دائمی تامین‌کننده</h3>
            <p className="text-xs text-slate-500 mt-1">
              این عمل غیرقابل بازگشت است؛ برای تأیید، نام تامین‌کننده را دقیقاً تایپ کنید.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <label className="block text-sm font-medium text-slate-700 mb-1.5">نام تامین‌کننده</label>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={supplier.name}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-rose-400"
        />

        <div className="flex items-center justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={() => void run()}
            disabled={!matches || deleting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
            حذف دائمی
          </button>
        </div>
      </div>
    </div>
  )
}
