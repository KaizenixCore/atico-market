import React, { useState } from 'react'
import { ChevronDown, Pencil, Trash2, Palette, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { deleteAttribute, type ProductAttribute, type AttributeDisplayType } from '@/lib/attributes-api'
import { ConfirmDialog } from './ConfirmDialog'
import { AttributeFormModal } from './AttributeFormModal'
import { ValueEditor } from './ValueEditor'

const displayTypeLabel: Record<AttributeDisplayType, string> = {
  text: 'متن',
  color: 'رنگ',
  image: 'تصویر',
  dropdown: 'لیست بازشو',
}

interface AttributeCardProps {
  attribute: ProductAttribute
  onUpdate: (attr: ProductAttribute) => void
  onDelete: (id: string, name: string) => void
}

export function AttributeCard({ attribute, onUpdate, onDelete }: AttributeCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const valueCount = attribute.values?.length || 0

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteAttribute(attribute.id)
      onDelete(attribute.id, attribute.name)
      setShowDeleteConfirm(false)
    } catch (e: any) {
      console.error(e)
      setShowDeleteConfirm(false)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden card-shadow">
      {/* Header / accordion toggle */}
      <div
        className="flex items-center gap-3 p-4 cursor-pointer select-none hover:bg-slate-50/50 transition-colors"
        onClick={() => setExpanded(v => !v)}
        role="button"
        tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(v => !v) } }}
        aria-expanded={expanded}
      >
        <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', attribute.display_type === 'color' ? 'bg-rose-50' : 'bg-indigo-50')}>
          <Palette className={cn('w-5 h-5', attribute.display_type === 'color' ? 'text-rose-500' : 'text-indigo-500')} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-bold text-slate-800 truncate">{attribute.name}</p>
            {!attribute.is_active && (
              <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-full font-medium">غیرفعال</span>
            )}
          </div>
          <p className="text-xs text-slate-400 truncate mt-0.5" dir="ltr">{attribute.slug}</p>
        </div>

        <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
          <span className="text-[10px] text-slate-400">{displayTypeLabel[attribute.display_type]}</span>
          <span className="text-[10px] text-slate-400">{valueCount} مقدار</span>
        </div>

        <ChevronDown className={cn('w-4 h-4 text-slate-400 flex-shrink-0 transition-transform', expanded && 'rotate-180')} />
      </div>

      {/* Expanded values */}
      {expanded && (
        <div className="border-t border-slate-100 px-4 py-4 bg-slate-50/30">
          <ValueEditor attribute={attribute} onAttributeUpdated={onUpdate} />
        </div>
      )}

      {/* Action buttons */}
      <div className="flex items-center border-t border-slate-100">
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setExpanded(v => !v) }}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-slate-500 hover:bg-slate-50 transition-colors"
        >
          <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', expanded && 'rotate-180')} />
          {expanded ? 'بستن مقادیر' : 'مقادیر'}
        </button>
        <div className="w-px h-5 bg-slate-100" />
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setShowEditModal(true) }}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />ویرایش
        </button>
        <div className="w-px h-5 bg-slate-100" />
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setShowDeleteConfirm(true) }}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
        >
          {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}حذف
        </button>
      </div>

      {showEditModal && (
        <AttributeFormModal
          attribute={attribute}
          onClose={() => setShowEditModal(false)}
          onCreated={() => {}}
          onUpdated={updated => { onUpdate(updated); setShowEditModal(false) }}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmDialog
          title="حذف ویژگی"
          message={valueCount > 0
            ? `این ویژگی دارای ${valueCount} مقدار است. با حذف، همهٔ مقادیر آن نیز حذف (غیرفعال) می‌شوند. ادامه می‌دهید؟`
            : `آیا از حذف ویژگی «${attribute.name}» مطمئن هستید؟`}
          confirmLabel="حذف"
          cancelLabel="انصراف"
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </div>
  )
}