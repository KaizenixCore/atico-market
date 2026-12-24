import React, { useState } from 'react'
import { Palette, X, Loader2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { createAttribute, updateAttribute, type ProductAttribute, type AttributeDisplayType } from '@/lib/attributes-api'

const inp = (err: boolean) => cn(
  'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
)

interface AttributeFormModalProps {
  attribute?: ProductAttribute | null
  onClose: () => void
  onCreated: (attr: ProductAttribute) => void
  onUpdated?: (attr: ProductAttribute) => void
}

export function AttributeFormModal({ attribute = null, onClose, onCreated, onUpdated }: AttributeFormModalProps) {
  const isEdit = Boolean(attribute)
  const [name, setName] = useState(attribute?.name || '')
  const [slug, setSlug] = useState(attribute?.slug || '')
  const [displayType, setDisplayType] = useState<AttributeDisplayType>(attribute?.display_type || 'text')
  const [sortOrder, setSortOrder] = useState(attribute?.sort_order ?? 0)
  const [isActive, setIsActive] = useState(attribute?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !slug.trim()) {
      setError('نام و نامک الزامی است')
      return
    }
    const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
    if (!slugRegex.test(slug)) {
      setError('نامک فقط حروف کوچک، اعداد و خط تیره (مثلاً my-attr)')
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (isEdit && attribute) {
        const updated = await updateAttribute(attribute.id, {
          name: name.trim(),
          slug: slug.trim(),
          display_type: displayType,
          sort_order: Number(sortOrder) || 0,
          is_active: isActive,
        })
        onUpdated?.(updated)
      } else {
        const created = await createAttribute({
          name: name.trim(),
          slug: slug.trim(),
          display_type: displayType,
          sort_order: Number(sortOrder) || 0,
          is_active: isActive,
        })
        onCreated(created)
      }
    } catch (err: any) {
      const msg = err?.message || ''
      if (msg.includes('این نامک قبلاً') ) setError(msg)
      else if (msg.includes('شده است')) setError(msg)
      else setError(msg || 'خطا در ذخیره ویژگی')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={saving ? undefined : onClose}>
      <div className="bg-white rounded-2xl p-6 shadow-xl w-full max-w-md mx-4" onClick={e => e.stopPropagation()} dir="rtl" role="dialog" aria-modal="true" aria-labelledby="attr-form-title">
        <div className="flex items-center justify-between mb-4">
          <h3 id="attr-form-title" className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center"><Palette className="w-4 h-4 text-indigo-600" /></div>
            {isEdit ? 'ویرایش ویژگی' : 'افزودن ویژگی'}
          </h3>
          <button type="button" onClick={onClose} disabled={saving} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" aria-label="بستن"><X className="w-4 h-4" /></button>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-3 py-2 mb-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">نام <span className="text-rose-500">*</span></label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="مثال: رنگ" className={inp(false)} autoFocus />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">نامک (slug) <span className="text-rose-500">*</span></label>
            <input value={slug} onChange={e => setSlug(e.target.value)} placeholder="مثال: color" dir="ltr" className={cn(inp(false), 'text-left font-mono text-xs')} />
            <p className="text-xs text-slate-400">فقط حروف کوچک، اعداد و خط تیره</p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">نوع نمایش</label>
            <select value={displayType} onChange={e => setDisplayType(e.target.value as AttributeDisplayType)} className={cn(inp(false), 'cursor-pointer')}>
              <option value="text">متن (text)</option>
              <option value="color">رنگ (color)</option>
              <option value="image">تصویر (image)</option>
              <option value="dropdown">لیست بازشو (dropdown)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">ترتیب</label>
              <input type="number" min="0" value={sortOrder} onChange={e => setSortOrder(Number(e.target.value) || 0)} className={cn(inp(false), 'text-left')} dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">فعال</label>
              <div className="flex items-center h-[42px]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="sr-only peer" />
                  <div className="w-10 h-6 bg-slate-200 peer-checked:bg-indigo-600 rounded-full transition-colors"></div>
                  <div className="absolute translate-x-0"></div>
                  <span className="text-xs text-slate-500">{isActive ? 'فعال' : 'غیرفعال'}</span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex gap-2 mt-5 pt-4 border-t border-slate-100">
            <button type="submit" disabled={saving || !name.trim() || !slug.trim()} className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
              {saving ? <><Loader2 className="w-4 h-4 animate-spin" />در حال ذخیره...</> : <>{isEdit ? 'ذخیره تغییرات' : 'افزودن ویژگی'}</>}
            </button>
            <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-colors">انصراف</button>
          </div>
        </form>
      </div>
    </div>
  )
}