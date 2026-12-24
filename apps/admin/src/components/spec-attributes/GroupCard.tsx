import React, { useState } from 'react'
import { ChevronDown, Edit, Trash2, Plus, Settings2, FolderTree, Layers, List } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SpecAttribute, SpecAttributeGroup, SpecAttributeType } from '@/lib/spec-attributes-api'
import {
  listSpecAttributeValues,
  createSpecAttributeValue,
  updateSpecAttributeValue,
  deleteSpecAttributeValue,
  type SpecAttributeValue,
} from '@/lib/medusa-client'
import { ValueFormModal } from './ValueFormModal'
import { ConfirmDialog } from './ConfirmDialog'

const TYPE_BADGE: Record<SpecAttributeType, { label: string; className: string }> = {
  select: { label: 'انتخابی', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  multiselect: { label: 'چند انتخابی', className: 'bg-violet-50 text-violet-700 border-violet-200' },
  text: { label: 'متن', className: 'bg-slate-50 text-slate-600 border-slate-200' },
  number: { label: 'عدد', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  boolean: { label: 'بله/خیر', className: 'bg-amber-50 text-amber-700 border-amber-200' },
}

interface GroupCardProps {
  group: SpecAttributeGroup
  attributes: SpecAttribute[]
  onEditGroup: (group: SpecAttributeGroup) => void
  onDeleteGroup: (group: SpecAttributeGroup) => void
  onAddAttribute: (groupId: string) => void
  onEditAttribute: (attribute: SpecAttribute) => void
  onDeleteAttribute: (attribute: SpecAttribute) => void
}

export function GroupCard({
  group,
  attributes,
  onEditGroup,
  onDeleteGroup,
  onAddAttribute,
  onEditAttribute,
  onDeleteAttribute,
}: GroupCardProps) {
  const [open, setOpen] = useState(false)

  // ─── value accordion state ───
  const [openValuesFor, setOpenValuesFor] = useState<string | null>(null)
  const [values, setValues] = useState<SpecAttributeValue[]>([])
  const [valuesLoading, setValuesLoading] = useState(false)
  const [valuesError, setValuesError] = useState<string | null>(null)
  const [valueModalOpen, setValueModalOpen] = useState(false)
  const [editingValue, setEditingValue] = useState<SpecAttributeValue | null>(null)
  const [deletingValue, setDeletingValue] = useState(false)
  const [confirmDeleteValue, setConfirmDeleteValue] = useState<SpecAttributeValue | null>(null)

  // بارگذاری مقادیر با رعایت ترتیب sort_order که از سرور می‌آید
  const loadValues = async (attributeId: string) => {
    setValuesLoading(true)
    setValuesError(null)
    try {
      const data = await listSpecAttributeValues(attributeId)
      setValues(data)
    } catch (err: any) {
      setValuesError(err?.message || 'خطا در دریافت مقادیر')
    } finally {
      setValuesLoading(false)
    }
  }

  // بعد از ذخیره (create/update) → refetch تا ترتیب سرور حفظ شود
  const handleValueSaved = async (saved: SpecAttributeValue) => {
    setValueModalOpen(false)
    setEditingValue(null)
    if (openValuesFor) await loadValues(openValuesFor)
  }

  const handleConfirmDeleteValue = async () => {
    if (!confirmDeleteValue) return
    const attrId = confirmDeleteValue.attribute_id
    setDeletingValue(true)
    setValuesError(null)
    try {
      await deleteSpecAttributeValue(confirmDeleteValue.id)
      setConfirmDeleteValue(null)
      await loadValues(attrId)
    } catch (err: any) {
      // پیام فارسی سرور (مثلاً 409 «این مقدار به N محصول متصل است...») عیناً نمایش داده شود
      setValuesError(err?.message || 'خطا در حذف مقدار')
      setConfirmDeleteValue(null)
    } finally {
      setDeletingValue(false)
    }
  }

  const activeAttr = openValuesFor ? attributes.find((a) => a.id === openValuesFor) || null : null

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      {/* Group header */}
      <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-slate-50 transition-colors" onClick={() => setOpen(!open)}>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center flex-shrink-0">
            <FolderTree className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-800 truncate">{group.name}</p>
            <p className="text-xs text-slate-400" dir="ltr">{group.slug}</p>
          </div>
        </div>
        <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full whitespace-nowrap">
          {attributes.length} شاخصه
        </span>
        <ChevronDown className={cn('w-4 h-4 text-slate-400 transition-transform flex-shrink-0', open && 'rotate-180')} />
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 px-4 pb-3 border-b border-slate-100">
        <button type="button" onClick={() => onEditGroup(group)}
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 px-2 py-1 rounded-lg transition-colors">
          <Edit className="w-3.5 h-3.5" />ویرایش گروه
        </button>
        <button type="button" onClick={() => onDeleteGroup(group)}
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg transition-colors">
          <Trash2 className="w-3.5 h-3.5" />حذف گروه
        </button>
        <button type="button" onClick={() => onAddAttribute(group.id)}
          className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 px-2 py-1 rounded-lg transition-colors ml-auto">
          <Plus className="w-3.5 h-3.5" />افزودن شاخصه
        </button>
      </div>

      {/* Attributes list (accordion) */}
      {open && (
        <div className="p-3 space-y-2">
          {attributes.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">این گروه هنوز شاخصه‌ای ندارد</p>
          ) : (
            attributes.map((attr) => {
              const badge = TYPE_BADGE[attr.type]
              const canManageValues = attr.type === 'select' || attr.type === 'multiselect'
              const valuesOpen = canManageValues && openValuesFor === attr.id
              return (
                <div key={attr.id} className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-slate-800">{attr.name}</p>
                      <span className={cn('text-[10px] px-2 py-0.5 rounded-full border font-medium', badge.className)}>{badge.label}</span>
                      {attr.unit && <span className="text-[10px] text-slate-400">{attr.unit}</span>}
                      {attr.is_filterable && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200 font-medium">
                          <Settings2 className="w-3 h-3" />فیلتر
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5" dir="ltr">{attr.slug}</p>
                  </div>
                  {(attr.type === 'select' || attr.type === 'multiselect') && (
                    <button
                      type="button"
                      onClick={() => {
                        const opening = openValuesFor !== attr.id
                        setOpenValuesFor(opening ? attr.id : null)
                        if (opening) loadValues(attr.id)
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 text-xs px-2 py-1.5 rounded-lg transition-colors whitespace-nowrap',
                        openValuesFor === attr.id
                          ? 'text-indigo-700 bg-indigo-100 hover:bg-indigo-200'
                          : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50'
                      )}
                      title="مدیریت مقادیر"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {openValuesFor === attr.id ? 'بستن مقادیر' : 'مدیریت مقادیر'}
                    </button>
                  )}
                  <button type="button" onClick={() => onEditAttribute(attr)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="ویرایش شاخصه">
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => onDeleteAttribute(attr)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors" title="حذف شاخصه">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  {valuesOpen && (
                    <div className="w-full border-t border-slate-200 bg-white px-3 py-2">
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                          <List className="w-3.5 h-3.5 text-slate-400" />مقادیر ({values.length})
                        </span>
                        <button type="button" onClick={() => { setEditingValue(null); setValueModalOpen(true) }}
                          className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 px-2 py-1 rounded-lg transition-colors">
                          <Plus className="w-3.5 h-3.5" />افزودن مقدار
                        </button>
                      </div>

                      {valuesLoading ? (
                        <p className="text-xs text-slate-400 text-center py-4">در حال بارگذاری مقادیر...</p>
                      ) : valuesError ? (
                        <p className="text-xs text-rose-600 text-center py-3 bg-rose-50 border border-rose-100 rounded-lg">{valuesError}</p>
                      ) : values.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-4">این شاخصه هنوز مقداری ندارد</p>
                      ) : (
                        <div className="space-y-1.5">
                          {values.map((v) => {
                            const meta = v as SpecAttributeValue & { hex_color?: string; badge?: string }
                            return (
                              <div key={v.id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-sm text-slate-700">{v.value}</p>
                                    {meta.hex_color && (
                                      <span className="w-3.5 h-3.5 rounded-full border border-slate-300 inline-block"
                                        style={{ backgroundColor: meta.hex_color }} title={meta.hex_color} />
                                    )}
                                    {meta.badge && (
                                      <span className="text-[10px] px-2 py-0.5 rounded-full border font-medium bg-indigo-50 text-indigo-700 border-indigo-200">{meta.badge}</span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-400 mt-0.5" dir="ltr">{v.slug} · ترتیب: {v.sort_order}</p>
                                </div>
                                <button type="button" onClick={() => { setEditingValue(v); setValueModalOpen(true) }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="ویرایش مقدار">
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => setConfirmDeleteValue(v)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors" title="حذف مقدار">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {valueModalOpen && activeAttr && (
        <ValueFormModal
          attribute={activeAttr}
          value={editingValue}
          onClose={() => { setValueModalOpen(false); setEditingValue(null) }}
          onSaved={handleValueSaved}
        />
      )}

      <ConfirmDialog
        open={!!confirmDeleteValue}
        title="حذف مقدار"
        message={confirmDeleteValue ? `آیا از حذف مقدار «${confirmDeleteValue.value}» مطمئن هستید؟` : ''}
        onConfirm={handleConfirmDeleteValue}
        onCancel={() => setConfirmDeleteValue(null)}
        loading={deletingValue}
      />
    </div>
  )
}