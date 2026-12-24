import React, { useCallback, useEffect, useState } from 'react'
import { Plus, Search, Loader2, AlertCircle, CheckCircle2, ClipboardList } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { cn } from '@/lib/utils'
import {
  listSpecAttributeGroups,
  listSpecAttributes,
  deleteSpecAttributeGroup,
  deleteSpecAttribute,
  type SpecAttribute,
  type SpecAttributeGroup,
} from '@/lib/spec-attributes-api'
import { GroupCard } from '@/components/spec-attributes/GroupCard'
import { GroupFormModal } from '@/components/spec-attributes/GroupFormModal'
import { AttributeFormModal } from '@/components/spec-attributes/AttributeFormModal'
import { ConfirmDialog } from '@/components/spec-attributes/ConfirmDialog'

export function SpecAttributesPage() {
  const [groups, setGroups] = useState<SpecAttributeGroup[]>([])
  const [attributes, setAttributes] = useState<SpecAttribute[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  // Modals
  const [showGroupModal, setShowGroupModal] = useState(false)
  const [editingGroup, setEditingGroup] = useState<SpecAttributeGroup | null>(null)
  const [showAttrModal, setShowAttrModal] = useState(false)
  const [editingAttr, setEditingAttr] = useState<SpecAttribute | null>(null)
  const [preSelectedGroupId, setPreSelectedGroupId] = useState<string | undefined>(undefined)

  // Confirm dialogs
  const [confirmGroup, setConfirmGroup] = useState<SpecAttributeGroup | null>(null)
  const [confirmAttr, setConfirmAttr] = useState<SpecAttribute | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [gRes, aRes] = await Promise.all([
        listSpecAttributeGroups({ limit: 100 }),
        listSpecAttributes({ limit: 100 }),
      ])
      setGroups(gRes.groups || [])
      setAttributes(aRes.attributes || [])
    } catch (e: any) {
      setError(e?.message || 'خطا در دریافت مشخصات فنی')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filteredGroups = search.trim()
    ? groups.filter((g) => g.name.includes(search) || g.slug.includes(search))
    : groups

  const attributesOf = (groupId: string) => attributes.filter((a) => a.group_id === groupId)

  const handleGroupSaved = (group: SpecAttributeGroup) => {
    setGroups((prev) => {
      const exists = prev.some((g) => g.id === group.id)
      return exists ? prev.map((g) => (g.id === group.id ? group : g)) : [...prev, group]
    })
    setShowGroupModal(false)
    setEditingGroup(null)
    setSuccessMsg(`گروه «${group.name}» ذخیره شد`)
  }

  const handleAttrSaved = (attr: SpecAttribute) => {
    setAttributes((prev) => {
      const exists = prev.some((a) => a.id === attr.id)
      return exists ? prev.map((a) => (a.id === attr.id ? attr : a)) : [...prev, attr]
    })
    setShowAttrModal(false)
    setEditingAttr(null)
    setPreSelectedGroupId(undefined)
    setSuccessMsg(`شاخصه «${attr.name}» ذخیره شد`)
  }

  const handleDeleteGroup = async () => {
    if (!confirmGroup) return
    setDeleting(true)
    setError(null)
    try {
      await deleteSpecAttributeGroup(confirmGroup.id)
      setGroups((prev) => prev.filter((g) => g.id !== confirmGroup.id))
      setAttributes((prev) => prev.filter((a) => a.group_id !== confirmGroup.id))
      setSuccessMsg(`گروه «${confirmGroup.name}» حذف شد`)
      setConfirmGroup(null)
    } catch (e: any) {
      // Show the exact 409 message from backend (e.g. "این گروه دارای N شاخصه فعال است...")
      setError(e?.message || 'خطا در حذف گروه')
    } finally {
      setDeleting(false)
    }
  }

  const handleDeleteAttr = async () => {
    if (!confirmAttr) return
    setDeleting(true)
    setError(null)
    try {
      const res = (await deleteSpecAttribute(confirmAttr.id)) as {
        id: string
        deleted: boolean
        deleted_values_count?: number
      }
      setAttributes((prev) => prev.filter((a) => a.id !== confirmAttr.id))
      const count = res?.deleted_values_count ?? 0
      setSuccessMsg(
        count > 0
          ? `شاخصه «${confirmAttr.name}» و ${count} مقدار آن حذف شد`
          : `شاخصه «${confirmAttr.name}» حذف شد`
      )
      setConfirmAttr(null)
    } catch (e: any) {
      setError(e?.message || 'خطا در حذف شاخصه')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-5" dir="rtl">
      <PageHeader title="مدیریت مشخصات فنی" subtitle="گروه‌ها و شاخصه‌های فنی محصولات را مدیریت کنید">
        <button
          type="button"
          onClick={() => { setEditingGroup(null); setShowGroupModal(true) }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />افزودن گروه
        </button>
      </PageHeader>

      {successMsg && (
        <div className="flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-700 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0" />
          {successMsg}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-3 px-4 py-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-500 flex-shrink-0" />
          {error}
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="جستجوی گروه..."
          className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
        />
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin ml-2" />
          در حال بارگذاری...
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="text-center py-12 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50">
          <ClipboardList className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">هنوز گروهی ثبت نشده</p>
          <p className="text-xs text-slate-400 mt-1">از دکمه «افزودن گروه» برای شروع استفاده کنید</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              attributes={attributesOf(group.id)}
              onEditGroup={(g) => { setEditingGroup(g); setShowGroupModal(true) }}
              onDeleteGroup={(g) => setConfirmGroup(g)}
              onAddAttribute={(gid) => { setEditingAttr(null); setPreSelectedGroupId(gid); setShowAttrModal(true) }}
              onEditAttribute={(a) => { setEditingAttr(a); setPreSelectedGroupId(undefined); setShowAttrModal(true) }}
              onDeleteAttribute={(a) => setConfirmAttr(a)}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      {showGroupModal && (
        <GroupFormModal
          group={editingGroup}
          onClose={() => { setShowGroupModal(false); setEditingGroup(null) }}
          onSaved={handleGroupSaved}
        />
      )}

      {showAttrModal && (
        <AttributeFormModal
          groups={groups}
          preSelectedGroupId={preSelectedGroupId}
          attribute={editingAttr}
          onClose={() => { setShowAttrModal(false); setEditingAttr(null); setPreSelectedGroupId(undefined) }}
          onSaved={handleAttrSaved}
        />
      )}

      <ConfirmDialog
        open={!!confirmGroup}
        title="حذف گروه"
        message={confirmGroup ? `آیا از حذف گروه «${confirmGroup.name}» مطمئن هستید؟` : ''}
        onConfirm={handleDeleteGroup}
        onCancel={() => setConfirmGroup(null)}
        loading={deleting}
      />

      <ConfirmDialog
        open={!!confirmAttr}
        title="حذف شاخصه"
        message={confirmAttr ? `آیا از حذف شاخصه «${confirmAttr.name}» مطمئن هستید؟` : ''}
        onConfirm={handleDeleteAttr}
        onCancel={() => setConfirmAttr(null)}
        loading={deleting}
      />
    </div>
  )
}