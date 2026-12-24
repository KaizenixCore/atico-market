import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Palette, Plus, Search, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { cn } from '@/lib/utils'
import {
  listAttributes,
  type ProductAttribute,
} from '@/lib/attributes-api'
import { AttributeCard } from '@/components/attributes/AttributeCard'
import { AttributeFormModal } from '@/components/attributes/AttributeFormModal'

const inp = (err: boolean) => cn(
  'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
)

export function AttributesPage() {
  const [attributes, setAttributes] = useState<ProductAttribute[]>([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [isActiveFilter, setIsActiveFilter] = useState<'all' | 'true' | 'false'>('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await listAttributes({
        q: search || undefined,
        is_active: isActiveFilter === 'all' ? undefined : isActiveFilter === 'true',
        limit: 100,
      })
      setAttributes(res.product_attributes || [])
      setCount(res.count || 0)
    } catch (e: any) {
      setError(e?.message || 'خطا در دریافت متغیرها')
    } finally {
      setLoading(false)
    }
  }, [search, isActiveFilter])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => { load() }, 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [load])

  const handleCreate = (attr: ProductAttribute) => {
    setAttributes(prev => [...prev, attr].sort((a, b) => a.sort_order - b.sort_order))
    setCount(prev => prev + 1)
    setShowCreateModal(false)
    setSuccessMsg(`متغیر «${attr.name}» با موفقیت ساخته شد`)
  }

  const handleUpdate = (updated: ProductAttribute) => {
    setAttributes(prev => prev.map(a => (a.id === updated.id ? updated : a)))
    setSuccessMsg(`متغیر «${updated.name}» با موفقیت ویرایش شد`)
  }

  const handleDelete = (id: string, name: string) => {
    setAttributes(prev => prev.filter(a => a.id !== id))
    setCount(prev => Math.max(0, prev - 1))
    setSuccessMsg(`متغیر «${name}» با موفقیت حذف شد`)
  }

  return (
    <div className="space-y-5" dir="rtl">
      <PageHeader title="مدیریت متغیرها" subtitle="متغیرهای محصولات متغیر (رنگ، سایز و ...) را مدیریت کنید" />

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

      {/* Toolbar: search + filter + add */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="جستجوی نام یا نامک..."
            className={cn(inp(false), 'pr-10')}
          />
        </div>
        <select
          value={isActiveFilter}
          onChange={e => setIsActiveFilter(e.target.value as any)}
          className={cn(inp(false), 'sm:w-40 cursor-pointer')}
          aria-label="فیلتر وضعیت"
        >
          <option value="all">همه</option>
          <option value="true">فعال</option>
          <option value="false">غیرفعال</option>
        </select>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />افزودن متغیر
        </button>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin ml-2" />
          در حال بارگذاری...
        </div>
      ) : attributes.length === 0 ? (
        <div className="text-center py-12 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50">
          <Palette className="w-12 h-12 text-slate-200 mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">هنوز متغیری ثبت نشده</p>
          <p className="text-xs text-slate-400 mt-1">از دکمه «افزودن متغیر» برای ثبت اولین متغیر استفاده کنید</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {attributes.map(attr => (
            <AttributeCard
              key={attr.id}
              attribute={attr}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {showCreateModal && (
        <AttributeFormModal
          onClose={() => setShowCreateModal(false)}
          onCreated={handleCreate}
        />
      )}
    </div>
  )
}