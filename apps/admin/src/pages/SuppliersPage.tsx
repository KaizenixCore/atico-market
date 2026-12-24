import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Search, Archive, RotateCcw, Pencil, Trash2, Users } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable } from '@/components/shared/DataTable'
import { cn } from '@/lib/utils'
import { toPersianDigits } from '@/lib/format'
import {
  archiveSupplier,
  listSuppliers,
  type SupplierRow,
  type SupplierStatus,
} from '@/lib/suppliers-api'
import { SupplierFormDrawer } from '@/components/suppliers/SupplierFormDrawer'
import { SupplierDetailDrawer } from '@/components/suppliers/SupplierDetailDrawer'
import { HardDeleteDialog } from '@/components/suppliers/HardDeleteDialog'

const PAGE_SIZE = 20

const TABS: { key: SupplierStatus; label: string }[] = [
  { key: 'active', label: 'فعال' },
  { key: 'archived', label: 'بایگانی‌شده' },
  { key: 'all', label: 'همه' },
]

export function SuppliersPage() {
  const [rows, setRows] = useState<SupplierRow[]>([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<SupplierStatus>('active')
  const [page, setPage] = useState(0)
  const debounce = useRef<number | null>(null)

  // Detail / edit / delete
  const [detailId, setDetailId] = useState<string | null>(null)
  const [formSupplier, setFormSupplier] = useState<SupplierRow | 'new' | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SupplierRow | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await listSuppliers({
        q: q || undefined,
        status,
        page: page + 1,
        pageSize: PAGE_SIZE,
      })
      setRows(res.suppliers || [])
      setCount(res.count || 0)
    } catch (e: any) {
      setError(e?.message || 'خطا در دریافت تامین‌کننده‌ها')
      setRows([])
      setCount(0)
    } finally {
      setLoading(false)
    }
  }, [q, status, page])

  useEffect(() => {
    void load()
  }, [load])

  // Debounced search (resets to page 0).
  useEffect(() => {
    if (debounce.current) window.clearTimeout(debounce.current)
    debounce.current = window.setTimeout(() => {
      setQ(input.trim())
      setPage(0)
    }, 400)
    return () => {
      if (debounce.current) window.clearTimeout(debounce.current)
    }
  }, [input])

  const refresh = useCallback(() => void load(), [load])

  const handleToggleArchive = useCallback(
    async (row: SupplierRow) => {
      const wanted = row.deleted_at === null
      try {
        await archiveSupplier(row.id, wanted)
        refresh()
      } catch (e: any) {
        setError(e?.message || 'خطا در تغییر وضعیت بایگانی')
      }
    },
    [refresh]
  )

  const detailSupplier = rows.find((r) => r.id === detailId) ?? null

  const columns = useMemo<ColumnDef<SupplierRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'نام',
        cell: ({ row }) => (
          <span className="font-medium text-slate-800">{row.original.name}</span>
        ),
      },
      {
        accessorKey: 'phone',
        header: 'تلفن',
        cell: ({ row }) => (
          <span dir="ltr" className="text-slate-600">
            {row.original.phone || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'address',
        header: 'آدرس',
        cell: ({ row }) => (
          <span className="text-slate-500 truncate max-w-[12rem] block">
            {row.original.address || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'وضعیت',
        cell: ({ row }) => {
          const s = row.original
          if (s.deleted_at) {
            return (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-medium">
                <Archive className="w-3 h-3" /> بایگانی‌شده
              </span>
            )
          }
          return s.is_active ? (
            <span className="inline-flex items-center px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-medium">
              فعال
            </span>
          ) : (
            <span className="inline-flex items-center px-2 py-1 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-medium">
              غیرفعال
            </span>
          )
        },
      },
      {
        id: 'product_count',
        header: 'تعداد محصول',
        // G60-B deviation: GET /admin/suppliers does not return a product count.
        cell: () => <span className="text-slate-400">—</span>,
      },
      {
        id: 'actions',
        header: 'عملیات',
        cell: ({ row }) => {
          const s = row.original
          return (
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="ویرایش"
                onClick={(e) => {
                  e.stopPropagation()
                  setFormSupplier(s)
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                title={s.deleted_at ? 'بازیابی' : 'بایگانی'}
                onClick={(e) => {
                  e.stopPropagation()
                  void handleToggleArchive(s)
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                {s.deleted_at ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
              </button>
              <button
                type="button"
                title="حذف دائمی"
                onClick={(e) => {
                  e.stopPropagation()
                  setDeleteTarget(s)
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )
        },
      },
    ],
    [handleToggleArchive]
  )

  return (
    <div dir="rtl" className="p-6">
      <PageHeader
        title="تامین‌کننده‌ها"
        subtitle="مدیریت تامین‌کنندگان، بایگانی و حذف دائمی"
      >
        <button
          type="button"
          onClick={() => setFormSupplier('new')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          افزودن تامین‌کننده
        </button>
      </PageHeader>

      <div className="bg-white rounded-2xl card-shadow p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 self-start">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setStatus(t.key)
                  setPage(0)
                }}
                className={cn(
                  'px-4 py-2 rounded-lg text-xs font-medium transition-colors',
                  status === t.key
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="جستجوی نام، تلفن یا آدرس…"
              className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <DataTable<SupplierRow>
          data={rows}
          columns={columns}
          isLoading={loading}
          pageSize={PAGE_SIZE}
          pageIndex={page}
          onPageIndexChange={setPage}
          totalCount={count}
          showPagination
          emptyMessage={
            status === 'archived'
              ? 'تامین‌کنندهٔ بایگانی‌شده‌ای یافت نشد'
              : status === 'all'
                ? 'تامین‌کننده‌ای ثبت نشده است'
                : 'تامین‌کنندهٔ فعالی یافت نشد'
          }
          onRowClick={(row) => setDetailId(row.id)}
          className="w-full"
        />
      </div>

      {formSupplier && (
        <SupplierFormDrawer
          supplier={formSupplier === 'new' ? null : formSupplier}
          onClose={() => setFormSupplier(null)}
          onSaved={() => {
            setFormSupplier(null)
            refresh()
          }}
        />
      )}

      {detailSupplier && (
        <SupplierDetailDrawer supplier={detailSupplier} onClose={() => setDetailId(null)} />
      )}

      <HardDeleteDialog
        supplier={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => {
          setDeleteTarget(null)
          refresh()
        }}
      />

      <div className="mt-4 text-xs text-slate-400 flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5" />
        {toPersianDigits(count)} تامین‌کننده
      </div>
    </div>
  )
}