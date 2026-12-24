import React, { useState } from 'react'
import { X, Loader2, AlertCircle, Palette, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  createAttribute,
  createAttributeValue,
  type AttributeDisplayType,
  type ProductAttribute,
  type ProductAttributeValue,
} from '@/lib/attributes-api'

const inp = (err: boolean) => cn(
  'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
)

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const colorRegex = /^#[0-9a-fA-F]{6}$/

interface QuickCreateAttributeModalProps {
  /** Existing attributes from the parent tab — used in "value" mode to resolve the attribute */
  existingAttributes: ProductAttribute[]
  onClose: () => void
  onCreated: (attr: ProductAttribute, value?: ProductAttributeValue) => void
}

export function QuickCreateAttributeModal({ existingAttributes, onClose, onCreated }: QuickCreateAttributeModalProps) {
  const [mode, setMode] = useState<'attribute' | 'value'>('attribute')
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [displayType, setDisplayType] = useState<AttributeDisplayType>('text')
  // Value fields
  const [value, setValue] = useState('')
  const [valueSlug, setValueSlug] = useState('')
  const [colorHex, setColorHex] = useState('')
  const [attributeId, setAttributeId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (mode === 'attribute') {
      if (!name.trim() || !slug.trim()) { setError('نام و نامک الزامی است'); return }
      if (!slugRegex.test(slug)) { setError('نامک فقط حروف کوچک، اعداد و خط تیره'); return }
      setSaving(true)
      try {
        const created = await createAttribute({
          name: name.trim(),
          slug: slug.trim(),
          display_type: displayType,
        })
        onCreated(created)
      } catch (err: any) {
        const msg = err?.message || ''
        if (msg.includes('این نامک قبلاً') ) setError(msg)
        else if (msg.includes('شده است')) setError(msg)
        else setError(msg || 'خطا در ساخت ویژگی')
      } finally {
        setSaving(false)
      }
    } else {
      if (!attributeId || !value.trim() || !valueSlug.trim()) {
        setError('ویژگی، مقدار و نامک الزامی است')
        return
      }
      if (!slugRegex.test(valueSlug)) { setError('نامک فقط حروف کوچک، اعداد و خط تیره'); return }
      if (displayType === 'color' && colorHex && !colorRegex.test(colorHex)) {
        setError('کد رنگ باید به شکل #RRGGBB باشد')
        return
      }
      setSaving(true)
      try {
        const created = await createAttributeValue(attributeId, {
          value: value.trim(),
          slug: valueSlug.trim(),
          ...(displayType === 'color' ? { color_hex: colorHex || undefined } : {}),
        })
        // Resolve the attribute object from existingAttributes
        const attr = existingAttributes.find(a => a.id === attributeId)
        onCreated(attr as ProductAttribute, created)
      } catch (err: any) {
        const msg = err?.message || ''
        if (msg.includes('این مقدار در این ویژگی')) setError(msg)
        else if (msg.includes('شده است')) setError(msg)
        else setError(msg || 'خطا در ساخت مقدار')
      } finally {
        setSaving(false)
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={saving ? undefined : onClose}>
      <div className="bg-white rounded-2xl p-6 shadow-xl w-full max-w-md mx-4" onClick={e => e.stopPropagation()} dir="rtl" role="dialog" aria-modal="true" aria-labelledby="quick-create-title">
        <div className="flex items-center justify-between mb-4">
          <h3 id="quick-create-title" className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center"><Palette className="w-4 h-4 text-indigo-600" /></div>
            {mode === 'attribute' ? 'ساخت ویژگی جدید' : 'افزودن مقدار جدید'}
          </h3>
          <button type="button" onClick={onClose} disabled={saving} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors" aria-label="بستن"><X className="w-4 h-4" /></button>
        </div>

        {/* Mode toggle */}
        <div className="flex gap-1 mb-4 p-1 bg-slate-50 rounded-xl">
          <button
            type="button"
            onClick={() => { setMode('attribute'); setError(null) }}
            className={cn('flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors', mode === 'attribute' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500')}
          >
            ویژگی جدید
          </button>
          <button
            type="button"
            onClick={() => { setMode('value'); setError(null) }}
            className={cn('flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors', mode === 'value' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500')}
          >
            مقدار جدید
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-3 py-2 mb-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'attribute' ? (
            <>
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
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">شناسه ویژگی (attribute_id) <span className="text-rose-500">*</span></label>
                <input value={attributeId} onChange={e => setAttributeId(e.target.value)} placeholder="pattr_..." dir="ltr" className={cn(inp(false), 'text-left font-mono text-xs')} />
                <p className="text-xs text-slate-400">شناسه ویژگی را از لیست ویژگی‌ها کپی کنید</p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">مقدار <span className="text-rose-500">*</span></label>
                <input value={value} onChange={e => setValue(e.target.value)} placeholder="مثال: قرمز" className={inp(false)} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-700">نامک (slug) <span className="text-rose-500">*</span></label>
                <input value={valueSlug} onChange={e => setValueSlug(e.target.value)} placeholder="مثال: red" dir="ltr" className={cn(inp(false), 'text-left font-mono text-xs')} />
              </div>
              {displayType === 'color' && (
                <div className="flex items-center gap-2">
                  <input type="color" value={colorHex || '#000000'} onChange={e => setColorHex(e.target.value)} className="w-9 h-9 rounded cursor-pointer border border-slate-200 bg-white" aria-label="انتخاب رنگ" />
                  <input value={colorHex} onChange={e => setColorHex(e.target.value)} placeholder="#RRGGBB" dir="ltr" className={cn(inp(false), 'text-left font-mono text-xs')} />
                </div>
              )}
            </>
          )}

          <div className="flex gap-2 mt-5">
            <button type="submit" disabled={saving} className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
              {saving ? <><Loader2 className="w-4 h-4 animate-spin" />در حال ذخیره...</> : <><Plus className="w-4 h-4" />{mode === 'attribute' ? 'ساخت ویژگی' : 'افزودن مقدار'}</>}
            </button>
            <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-colors">انصراف</button>
          </div>
        </form>
      </div>
    </div>
  )
}