import React, { useEffect, useMemo, useState } from 'react'
import { Loader2, AlertCircle, FolderTree, ChevronDown, Layers, Check, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toPersianDigits } from '@/lib/format'
import {
  getSpecAttributesTree,
  type SpecTreeGroup,
  type SpecTreeAttribute,
  type ProductSpecValueRow,
} from '@/lib/medusa-client'

interface SpecValuesEditorProps {
  /** ردیف‌های فعلی مشخصات محصول (seed اولیه) */
  initialRows?: ProductSpecValueRow[]
  /** با هر تغییر کاربر، ردیف‌های جدید به والد داده می‌شود */
  onChange?: (rows: ProductSpecValueRow[]) => void
}

type ScalarValue = { custom_value: string; numeric_value: number | null }

/** هایلایت case-insensitive بخش منطبق با جستجو (کاراکترهای regex escape می‌شوند) */
function highlightMatch(text: string, q: string): React.ReactNode {
  const qq = (q || '').trim()
  if (!qq) return text
  const escaped = qq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'ig'))
  const lower = qq.toLowerCase()
  return parts.map((part, i) =>
    part.toLowerCase() === lower ? (
      <mark key={i} className="bg-yellow-200/70 dark:bg-yellow-500/30 rounded px-0.5">{part}</mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  )
}

export function SpecValuesEditor({ initialRows = [], onChange }: SpecValuesEditorProps) {
  const [groups, setGroups] = useState<SpecTreeGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openGroupIds, setOpenGroupIds] = useState<Set<string>>(new Set())
  // D3-B: جستجوی نمایشی (بدون تغییر state انتخاب) — فقط فیلتر view
  const [query, setQuery] = useState('')

  // وضعیت باز/بسته به‌صورت مشتق‌شده: هنگام جستجو همه‌ی گروه‌ها بازند،
  // ولی state کاربر با پاک شدن جستجو به حالت قبلی برمی‌گردد
  const isSearching = query.trim().length > 0
  const isGroupOpen = (id: string) => (isSearching ? true : openGroupIds.has(id))
  // attribute_id → value_id های انتخاب‌شده (select/multiselect)
  const [selectedValueIds, setSelectedValueIds] = useState<Record<string, string[]>>({})
  // attribute_id → مقدار اسکالر (number/text/boolean)
  const [scalarValues, setScalarValues] = useState<Record<string, ScalarValue>>({})
  // اگر کاربر چیزی را عوض کرده باشد، تغییرات بعدی initialRows نباید seed را بازنشانی کند
  const editedRef = React.useRef(false)

  // فیلتر نمایشی بر اساس جستجو (case-insensitive، روی نام شاخصه و مقادیر)
  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return groups
    return groups
      .map((g) => ({
        ...g,
        attributes: g.attributes.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            (a.values || []).some((v) => v.value.toLowerCase().includes(q))
        ),
      }))
      .filter((g) => g.attributes.length > 0)
  }, [groups, query])

  // بارگذاری کاتالوگ (گروه → شاخصه → مقدار) در یک درخواست
  useEffect(() => {
    let mounted = true
    getSpecAttributesTree()
      .then((tree) => { if (mounted) setGroups(tree || []) })
      .catch((e: any) => { if (mounted) setError(e?.message || 'خطا در دریافت مشخصات فنی') })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [])

  // seed از روی ردیف‌های فعلی محصول (فقط وقتی کاربر هنوز چیزی عوض نکرده)
  useEffect(() => {
    if (editedRef.current) return
    const valueIds: Record<string, string[]> = {}
    const scalars: Record<string, ScalarValue> = {}
    for (const row of initialRows) {
      if (row.value_id) {
        valueIds[row.attribute_id] = valueIds[row.attribute_id] || []
        valueIds[row.attribute_id].push(row.value_id)
      } else {
        scalars[row.attribute_id] = {
          custom_value: row.custom_value || '',
          numeric_value: row.numeric_value,
        }
      }
    }
    setSelectedValueIds(valueIds)
    setScalarValues(scalars)
  }, [initialRows])

  const emitRows = (valueIds: Record<string, string[]>, scalars: Record<string, ScalarValue>) => {
    const rows: ProductSpecValueRow[] = []
    for (const g of groups) {
      for (const attr of g.attributes) {
        if (attr.type === 'select' || attr.type === 'multiselect') {
          for (const vid of valueIds[attr.id] || []) {
            rows.push({ attribute_id: attr.id, value_id: vid, custom_value: null, numeric_value: null })
          }
        } else {
          const sv = scalars[attr.id]
          if (sv && (sv.custom_value.trim() || sv.numeric_value != null)) {
            rows.push({
              attribute_id: attr.id,
              value_id: null,
              custom_value: sv.custom_value.trim() || null,
              numeric_value: sv.numeric_value,
            })
          }
        }
      }
    }
    onChange?.(rows)
  }

  const toggleValue = (attrId: string, valueId: string, multi: boolean) => {
    editedRef.current = true
    const cur = selectedValueIds[attrId] || []
    const next = multi
      ? (cur.includes(valueId) ? cur.filter((v) => v !== valueId) : [...cur, valueId])
      : (cur.includes(valueId) ? [] : [valueId])
    const nextMap = { ...selectedValueIds, [attrId]: next }
    setSelectedValueIds(nextMap)
    emitRows(nextMap, scalarValues)
  }

  const updateScalar = (attr: SpecTreeAttribute, custom_value: string) => {
    editedRef.current = true
    const numeric_value = attr.type === 'number'
      ? (custom_value.trim() === '' ? null : Number(custom_value))
      : null
    const nextScalars = { ...scalarValues, [attr.id]: { custom_value, numeric_value } }
    setScalarValues(nextScalars)
    emitRows(selectedValueIds, nextScalars)
  }

  const toggleGroup = (gid: string) => {
    // هنگام جستجو، گروه‌ها خودکار بازند؛ روی state کاربر دست نزن تا
    // با پاک شدن جستجو، حالت قبلی دقیقاً برگردد
    if (isSearching) return
    setOpenGroupIds((prev) => {
      const next = new Set(prev)
      if (next.has(gid)) next.delete(gid)
      else next.add(gid)
      return next
    })
  }

  return (
    <div className="space-y-2">
      {error && (
        <div className="flex items-center gap-2 px-3 py-2 bg-rose-50 border border-rose-100 rounded-lg text-xs text-rose-700">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}
        </div>
      )}

      {!loading && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }}
            placeholder="جستجوی شاخصه یا مقدار..."
            className="w-full px-3 py-2 pr-10 pl-9 text-sm border border-slate-200 rounded-lg bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => setQuery('')}
              title="پاک کردن جستجو"
              className="absolute left-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-6 text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin ml-2" />در حال بارگذاری مشخصات فنی...
        </div>
      ) : filteredGroups.length === 0 ? (
        <p className="text-xs text-slate-400 text-center py-4">
          {query.trim() ? 'چیزی پیدا نشد' : 'هنوز گروه/شاخصه‌ای تعریف نشده — از صفحه‌ی «مشخصات فنی» بسازید'}
        </p>
      ) : (
        <div className="space-y-1.5">
          {filteredGroups.map((g) => {
            const opened = isGroupOpen(g.group.id)
            const attrCount = g.attributes.length
            return (
              <div key={g.group.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <button type="button" onClick={() => toggleGroup(g.group.id)}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-right hover:bg-slate-50 transition-colors">
                  <FolderTree className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span className="flex-1 text-sm font-semibold text-slate-800">{g.group.name}</span>
                  <span className={cn('text-[10px] px-2 py-0.5 rounded-full', isSearching ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-500')}>{toPersianDigits(attrCount)} {isSearching ? 'نتیجه' : 'شاخصه'}</span>
                  <ChevronDown className={cn('w-4 h-4 text-slate-400 transition-transform shrink-0', opened && 'rotate-180')} />
                </button>

                <div className={cn('grid transition-all duration-300 ease-in-out', opened ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
                  <div className="overflow-hidden">
                  <div className="border-t border-slate-100 px-3 py-2 max-h-[360px] overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3">
                    {attrCount === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-2">شاخصه‌ای تعریف نشده</p>
                    ) : (
                      g.attributes.map((attr) => {
                        const multi = attr.type === 'select' || attr.type === 'multiselect'
                        const selected = selectedValueIds[attr.id] || []
                        const scalar = scalarValues[attr.id] || { custom_value: '', numeric_value: null }
                        return (
                          <div key={attr.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                            <div className="flex items-center gap-2 mb-2">
                              <Layers className="w-4 h-4 text-slate-300 shrink-0" />
                              <span className="text-sm font-semibold text-slate-700">{highlightMatch(attr.name, query)}</span>
                              {attr.unit && <span className="text-[10px] text-slate-400">{attr.unit}</span>}
                            </div>

                            {multi ? (
                              attr.values.length === 0 ? (
                                <p className="text-[11px] text-slate-400">مقداری تعریف نشده</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {attr.values.map((v) => {
                                    const active = selected.includes(v.id)
                                    return (
                                      <button key={v.id} type="button"
                                        onClick={() => toggleValue(attr.id, v.id, multi)}
                                        className={cn(
                                          'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-medium transition-all',
                                          active
                                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                            : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50'
                                        )}>
                                        {active && <Check className="w-4 h-4" />}
                                        {highlightMatch(v.value, query)}
                                      </button>
                                    )
                                  })}
                                </div>
                              )
                            ) : attr.type === 'boolean' ? (
                              <select
                                value={scalar.custom_value}
                                onChange={(e) => updateScalar(attr, e.target.value)}
                                className="w-full px-3 py-2 text-sm border rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                              >
                                <option value="">—</option>
                                <option value="بله">بله</option>
                                <option value="خیر">خیر</option>
                              </select>
                            ) : attr.type === 'number' ? (
                              <div className="relative">
                                <input
                                  type="number"
                                  value={scalar.numeric_value == null ? '' : String(scalar.numeric_value)}
                                  onChange={(e) => updateScalar(attr, e.target.value)}
                                  placeholder="عدد"
                                  className={cn(
                                    'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400',
                                    attr.unit && 'pr-16'
                                  )}
                                />
                                {attr.unit && (
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                                    {attr.unit}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <input
                                type="text"
                                value={scalar.custom_value}
                                onChange={(e) => updateScalar(attr, e.target.value)}
                                placeholder="مقدار را وارد کنید"
                                className="w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                              />
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}