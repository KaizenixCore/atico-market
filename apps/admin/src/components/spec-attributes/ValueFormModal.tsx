import React, { useState } from 'react'
import { X } from 'lucide-react'
import {
  createSpecAttributeValue,
  updateSpecAttributeValue,
  type SpecAttribute,
  type SpecAttributeValue,
} from '@/lib/medusa-client'
import { generateSlug } from '@/lib/slug-helper'

interface ValueFormModalProps {
  attribute: SpecAttribute
  value?: SpecAttributeValue | null
  onClose: () => void
  onSaved: (value: SpecAttributeValue) => void
}

export function ValueFormModal({ attribute, value, onClose, onSaved }: ValueFormModalProps) {
  const [text, setText] = useState(value?.value || '')
  const [slug, setSlug] = useState(value?.slug || '')
  // هنگام ویرایش، slug از پیش مقدار دارد → قفل است تا متن، آن را بازنویسی نکند
  const [slugLocked, setSlugLocked] = useState<boolean>(Boolean(value?.slug))
  const [sortOrder, setSortOrder] = useState<number>(value?.sort_order ?? 0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // تغییر متن: تا وقتی نامک دستی ویرایش نشده، از روی متن تولید شود
  const handleTextChange = (v: string) => {
    setText(v)
    if (!slugLocked) setSlug(generateSlug(v))
  }

  // دکمه «تولید مجدد نامک»: نامک را از روی متن بازسازی و قفل را آزاد میکند
  const handleAutoSlug = () => {
    setSlug(generateSlug(text))
    setSlugLocked(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() || !slug.trim()) {
      setError('مقدار و نامک (slug) الزامی است')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const saved = value
        ? await updateSpecAttributeValue(value.id, {
            value: text.trim(),
            slug: slug.trim(),
            sort_order: sortOrder,
          })
        : await createSpecAttributeValue({
            attribute_id: attribute.id,
            value: text.trim(),
            slug: slug.trim(),
            sort_order: sortOrder,
          })
      onSaved(saved)
    } catch (err: any) {
      // پیام فارسی سرور (مثلاً 409 «این مقدار برای این شاخصه از قبل وجود دارد») عیناً نمایش داده شود
      setError(err?.message || 'خطا در ذخیره مقدار')
    } finally {
      setSaving(false)
    }
  }

  const input = (err?: boolean) =>
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ' +
    (err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()} dir="rtl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-800">{value ? 'ویرایش مقدار' : 'افزودن مقدار'}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="px-3 py-2 mb-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">{error}</div>
        )}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              مقدار <span className="text-rose-500">*</span>
            </label>
            <input value={text} onChange={(e) => handleTextChange(e.target.value)} placeholder="مثال: سفید" className={input()} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              نامک (slug) <span className="text-rose-500">*</span>
            </label>
            <div className="flex gap-1.5">
              <input
                value={slug}
                onChange={(e) => { setSlug(e.target.value); setSlugLocked(true) }}
                placeholder="مثال: white"
                dir="ltr"
                className={input()}
              />
              <button
                type="button"
                onClick={handleAutoSlug}
                title="تولید مجدد نامک از روی مقدار"
                className="shrink-0 px-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 transition-colors text-xs"
              >
                ↻ تولید
              </button>
            </div>
            {!slugLocked && (
              <span className="block mt-1 text-[11px] text-slate-400">
                نامک بهصورت خودکار از روی مقدار تولید میشود
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">ترتیب</label>
            <input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} className={input()} />
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button type="submit" disabled={saving}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50">
            {saving ? 'در حال ذخیره...' : 'ذخیره'}
          </button>
          <button type="button" onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-colors">
            انصراف
          </button>
        </div>
      </form>
    </div>
  )
}