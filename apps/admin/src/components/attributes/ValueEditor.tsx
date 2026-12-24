import React, { useState } from 'react'
import { Plus, Pencil, Trash2, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  createAttributeValue,
  updateAttributeValue,
  deleteAttributeValue,
  type ProductAttribute,
  type ProductAttributeValue,
} from '@/lib/attributes-api'

const inp = (err: boolean) => cn(
  'w-full px-3 py-2 text-xs border rounded-lg bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
)

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const colorRegex = /^#[0-9a-fA-F]{6}$/

interface ValueEditorProps {
  attribute: ProductAttribute
  onAttributeUpdated: (attr: ProductAttribute) => void
}

type EditingState = {
  mode: 'create' | 'edit'
  valueId?: string
} | null

export function ValueEditor({ attribute, onAttributeUpdated }: ValueEditorProps) {
  const [values, setValues] = useState<ProductAttributeValue[]>(attribute.values || [])
  const [editing, setEditing] = useState<EditingState>(null)
  const [value, setValue] = useState('')
  const [slug, setSlug] = useState('')
  const [colorHex, setColorHex] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const isColor = attribute.display_type === 'color'
  const isImage = attribute.display_type === 'image'

  const resetForm = () => {
    setEditing(null)
    setValue('')
    setSlug('')
    setColorHex('')
    setImageUrl('')
    setError(null)
  }

  const startCreate = () => {
    resetForm()
    setEditing({ mode: 'create' })
  }

  const startEdit = (v: ProductAttributeValue) => {
    setEditing({ mode: 'edit', valueId: v.id })
    setValue(v.value)
    setSlug(v.slug)
    setColorHex(v.color_hex || '')
    setImageUrl(v.image_url || '')
    setError(null)
  }

  const submit = async () => {
    if (!value.trim() || !slug.trim()) { setError('مقدار و نامک الزامی است'); return }
    if (!slugRegex.test(slug)) { setError('نامک فقط حروف کوچک، اعداد و خط تیره'); return }
    if (isColor && colorHex && !colorRegex.test(colorHex)) { setError('کد رنگ باید به شکل #RRGGBB باشد'); return }

    setSaving(true)
    setError(null)
    try {
      let createdOrUpdated: ProductAttributeValue
      if (editing?.mode === 'edit' && editing.valueId) {
        createdOrUpdated = await updateAttributeValue(attribute.id, editing.valueId, {
          value: value.trim(),
          slug: slug.trim(),
          ...(isColor ? { color_hex: colorHex || undefined } : {}),
          ...(isImage ? { image_url: imageUrl || undefined } : {}),
        })
        setValues(prev => prev.map(v => (v.id === editing.valueId ? createdOrUpdated : v)))
      } else {
        createdOrUpdated = await createAttributeValue(attribute.id, {
          value: value.trim(),
          slug: slug.trim(),
          ...(isColor ? { color_hex: colorHex || undefined } : {}),
          ...(isImage ? { image_url: imageUrl || undefined } : {}),
        })
        setValues(prev => [...prev, createdOrUpdated])
      }
      onAttributeUpdated({ ...attribute, values: [...values, createdOrUpdated] })
      resetForm()
    } catch (err: any) {
      setError(err?.message || 'خطا در ذخیره مقدار')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (v: ProductAttributeValue) => {
    setDeletingId(v.id)
    try {
      await deleteAttributeValue(attribute.id, v.id)
      const next = values.filter(x => x.id !== v.id)
      setValues(next)
      onAttributeUpdated({ ...attribute, values: next })
    } catch (err: any) {
      setError(err?.message || 'خطا در حذف مقدار')
    } finally {
      setDeletingId(null)
    }
  }

  const sorted = [...values].sort((a, b) => a.sort_order - b.sort_order)

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-600">مقادیر ({values.length})</p>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 font-semibold bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />افزودن مقدار
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-3 py-2 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">
          {error}
        </div>
      )}

      {sorted.length === 0 ? (
        <p className="text-xs text-slate-400 py-3 text-center">هنوز مقداری ثبت نشده</p>
      ) : (
        <div className="space-y-1.5">
          {sorted.map(v => (
            <div key={v.id} className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200">
              {attribute.display_type === 'color' && v.color_hex && (
                <span className="w-5 h-5 rounded-full border border-slate-200 flex-shrink-0" style={{ backgroundColor: v.color_hex }} />
              )}
              {attribute.display_type === 'image' && v.image_url && (
                <img src={v.image_url} alt={v.value} className="w-5 h-5 rounded object-cover border border-slate-200 flex-shrink-0" />
              )}
              <span className="text-xs font-medium text-slate-700 flex-1 truncate">{v.value}</span>
              <span className="text-[10px] text-slate-400 font-mono" dir="ltr">{v.slug}</span>
              <button
                type="button"
                onClick={() => startEdit(v)}
                className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                aria-label="ویرایش مقدار"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(v)}
                disabled={deletingId === v.id}
                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-40"
                aria-label="حذف مقدار"
              >
                {deletingId === v.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/30 space-y-2">
          <p className="text-xs font-semibold text-indigo-700">
            {editing.mode === 'edit' ? 'ویرایش مقدار' : 'افزودن مقدار جدید'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={value} onChange={e => setValue(e.target.value)} placeholder="مقدار" className={inp(false)} autoFocus />
            <input value={slug} onChange={e => setSlug(e.target.value)} placeholder="نامک" dir="ltr" className={cn(inp(false), 'text-left font-mono')} />
          </div>
          {isColor && (
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colorHex || '#000000'}
                onChange={e => setColorHex(e.target.value)}
                className="w-9 h-9 rounded cursor-pointer border border-slate-200 bg-white"
                aria-label="انتخاب رنگ"
              />
              <input
                value={colorHex}
                onChange={e => setColorHex(e.target.value)}
                placeholder="#RRGGBB"
                dir="ltr"
                className={cn(inp(false), 'text-left font-mono')}
              />
            </div>
          )}
          {isImage && (
            <div>
              <input
                value={imageUrl}
                onChange={e => setImageUrl(e.target.value)}
                placeholder="https://example.com/image.jpg"
                dir="ltr"
                className={cn(inp(false), 'text-left font-mono')}
              />
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={submit}
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
              {editing.mode === 'edit' ? 'ذخیره' : 'افزودن'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium hover:bg-slate-50 transition-colors"
            >
              انصراف
            </button>
          </div>
        </div>
      )}
    </div>
  )
}