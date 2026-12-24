import React, { useState } from 'react'
import { X } from 'lucide-react'
import { createSpecAttribute, updateSpecAttribute, type SpecAttribute, type SpecAttributeGroup, type SpecAttributeType } from '@/lib/spec-attributes-api'
import { generateSlug } from '@/lib/slug-helper'

interface AttributeFormModalProps {
  groups: SpecAttributeGroup[]
  preSelectedGroupId?: string
  attribute?: SpecAttribute | null
  onClose: () => void
  onSaved: (attribute: SpecAttribute) => void
}

const TYPE_LABELS: Record<SpecAttributeType, string> = {
  select: 'انتخابی (select)',
  multiselect: 'چند انتخابی (multiselect)',
  text: 'متن (text)',
  number: 'عدد (number)',
  boolean: 'بله/خیر (boolean)',
}

export function AttributeFormModal({ groups, preSelectedGroupId, attribute, onClose, onSaved }: AttributeFormModalProps) {
  const [groupId, setGroupId] = useState(attribute?.group_id || preSelectedGroupId || '')
  const [name, setName] = useState(attribute?.name || '')
  const [slug, setSlug] = useState(attribute?.slug || '')
  // هنگام ویرایش، slug از پیش مقدار دارد → قفل است تا نام، آن را بازنویسی نکند
  const [slugLocked, setSlugLocked] = useState<boolean>(Boolean(attribute?.slug))
  const [type, setType] = useState<SpecAttributeType>(attribute?.type || 'text')
  const [unit, setUnit] = useState(attribute?.unit || '')
  const [isFilterable, setIsFilterable] = useState<boolean>(attribute?.is_filterable ?? false)
  const [isVisible, setIsVisible] = useState<boolean>(attribute?.is_visible ?? true)
  const [sortOrder, setSortOrder] = useState<number>(attribute?.sort_order ?? 0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // تغییر نام: تا وقتی نامک دستی ویرایش نشده، از روی نام تولید شود
  const handleNameChange = (value: string) => {
    setName(value)
    if (!slugLocked) setSlug(generateSlug(value))
  }

  // دکمه «تولید مجدد نامک»: نامک را از روی نام بازسازی و قفل را آزاد میکند
  const handleAutoSlug = () => {
    setSlug(generateSlug(name))
    setSlugLocked(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !slug.trim()) {
      setError('نام و نامک (slug) الزامی است')
      return
    }
    if (!groupId) {
      setError('گروه را انتخاب کنید')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload = {
        group_id: groupId,
        name: name.trim(),
        slug: slug.trim(),
        type,
        unit: unit.trim() || null,
        is_filterable: isFilterable,
        is_visible: isVisible,
        sort_order: sortOrder,
      }
      const saved = attribute
        ? await updateSpecAttribute(attribute.id, payload)
        : await createSpecAttribute(payload)
      onSaved(saved)
    } catch (err: any) {
      setError(err?.message || 'خطا در ذخیره شاخصه')
    } finally {
      setSaving(false)
    }
  }

  const input = (err?: boolean) =>
    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ' +
    (err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 shadow-xl w-full max-w-lg" onClick={(e) => e.stopPropagation()} dir="rtl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-800">{attribute ? 'ویرایش شاخصه' : 'افزودن شاخصه'}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="px-3 py-2 mb-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">{error}</div>
        )}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">گروه <span className="text-rose-500">*</span></label>
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={input(!groupId)}>
              <option value="">انتخاب گروه...</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">نام شاخصه <span className="text-rose-500">*</span></label>
              <input value={name} onChange={(e) => handleNameChange(e.target.value)} placeholder="مثال: ظرفیت" className={input()} />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">نامک (slug) <span className="text-rose-500">*</span></label>
              <div className="flex gap-1.5">
                <input
                  value={slug}
                  onChange={(e) => { setSlug(e.target.value); setSlugLocked(true) }}
                  placeholder="مثال: capacity"
                  dir="ltr"
                  className={input()}
                />
                <button
                  type="button"
                  onClick={handleAutoSlug}
                  title="تولید مجدد نامک از روی نام"
                  className="shrink-0 px-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 transition-colors text-xs"
                >
                  ↻ تولید
                </button>
              </div>
              {!slugLocked && (
                <span className="block mt-1 text-[11px] text-slate-400">
                  نامک بهصورت خودکار از روی نام تولید میشود
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">نوع</label>
              <select value={type} onChange={(e) => setType(e.target.value as SpecAttributeType)} className={input()}>
                {(Object.keys(TYPE_LABELS) as SpecAttributeType[]).map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">واحد</label>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="مثال: کیلوگرم" className={input()} />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">ترتیب</label>
              <input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} className={input()} />
            </div>
          </div>
          <div className="space-y-2 pt-1">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <label className={`flex items-center gap-2 text-sm cursor-pointer ${type === 'text' ? 'text-slate-400' : 'text-slate-700'}`}>
                  <input
                    type="checkbox"
                    checked={isFilterable}
                    disabled={type === 'text'}
                    onChange={(e) => setIsFilterable(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed"
                  />
                  نمایش در فیلتر فروشگاه (is_filterable)
                </label>
                {type === 'number' && isFilterable && (
                  <span className="inline-flex items-center gap-1 mt-1 text-[11px] text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-full px-2 py-0.5">
                    فیلتر بازهای (range)
                  </span>
                )}
                {type === 'text' && (
                  <span className="block mt-1 text-[11px] text-slate-400">
                    شاخصههای متنی قابل فیلتر نیستند، از نوع انتخابی استفاده کنید
                  </span>
                )}
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer flex-1">
                <input type="checkbox" checked={isVisible} onChange={(e) => setIsVisible(e.target.checked)} className="w-4 h-4 rounded border-slate-300 text-indigo-600" />
                نمایش در مشخصات فنی (is_visible)
              </label>
            </div>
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