import React, { useEffect, useState } from 'react'
import { Palette, Plus, Loader2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  listAttributes,
  type ProductAttribute,
  type ProductAttributeValue,
} from '@/lib/attributes-api'
import { QuickCreateAttributeModal } from './QuickCreateAttributeModal'

const inp = (err: boolean) => cn(
  'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
)

interface ProductAttributesTabProps {
  /** attribute_id -> array of value_id */
  selected: Record<string, string[]>
  onChange: (next: Record<string, string[]>) => void
}

export function ProductAttributesTab({ selected, onChange }: ProductAttributesTabProps) {
  const [attributes, setAttributes] = useState<ProductAttribute[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showQuickCreate, setShowQuickCreate] = useState(false)

  const load = async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await listAttributes({ limit: 100 })
      setAttributes(res.product_attributes || [])
    } catch (e: any) {
      setError(e?.message || 'خطا در دریافت ویژگی‌ها')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const toggleValue = (attrId: string, valueId: string) => {
    const current = selected[attrId] || []
    const next = current.includes(valueId)
      ? current.filter(v => v !== valueId)
      : [...current, valueId]
    onChange({ ...selected, [attrId]: next })
  }

  const handleQuickCreated = (attr: ProductAttribute, value?: ProductAttributeValue) => {
    // Add new attribute to list
    setAttributes(prev => {
      const exists = prev.some(a => a.id === attr.id)
      return exists ? prev : [...prev, attr]
    })
    // If a value was created, auto-select it
    if (value) {
      const current = selected[attr.id] || []
      if (!current.includes(value.id)) {
        onChange({ ...selected, [attr.id]: [...current, value.id] })
      }
    }
    setShowQuickCreate(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center">
            <Palette className="w-4 h-4 text-indigo-600" />
          </div>
          <h3 className="text-base font-semibold text-slate-800">ویژگی‌های محصول</h3>
        </div>
        <button
          type="button"
          onClick={() => setShowQuickCreate(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />ویژگی جدید
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-3 py-2 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin ml-2" />در حال بارگذاری...
        </div>
      ) : attributes.length === 0 ? (
        <div className="text-center py-8 rounded-xl border-2 border-dashed border-slate-200">
          <Palette className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm text-slate-500 font-medium">هنوز ویژگی‌ای تعریف نشده</p>
          <p className="text-xs text-slate-400 mt-1">از دکمه «ویژگی جدید» استفاده کنید</p>
        </div>
      ) : (
        <div className="space-y-3">
          {attributes.map(attr => {
            const selectedValues = selected[attr.id] || []
            const values = attr.values || []
            return (
              <div key={attr.id} className="p-4 rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-sm font-bold text-slate-800">{attr.name}</p>
                    <p className="text-xs text-slate-400" dir="ltr">{attr.slug}</p>
                  </div>
                  <span className="text-[10px] text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full">
                    {selectedValues.length} انتخاب
                  </span>
                </div>

                {values.length === 0 ? (
                  <p className="text-xs text-slate-400">این ویژگی مقداری ندارد</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {values.map(v => {
                      const active = selectedValues.includes(v.id)
                      const isColor = attr.display_type === 'color'
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => toggleValue(attr.id, v.id)}
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all',
                            active
                              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-200'
                              : 'bg-slate-50 text-slate-600 border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50'
                          )}
                        >
                          {isColor && v.color_hex && (
                            <span className="w-3 h-3 rounded-full border border-white/40" style={{ backgroundColor: v.color_hex }} />
                          )}
                          {v.value}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showQuickCreate && (
        <QuickCreateAttributeModal
          existingAttributes={attributes}
          onClose={() => setShowQuickCreate(false)}
          onCreated={handleQuickCreated}
        />
      )}
    </div>
  )
}