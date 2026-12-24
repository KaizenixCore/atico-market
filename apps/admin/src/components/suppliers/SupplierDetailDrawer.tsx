import React, { useCallback, useEffect, useState } from 'react'
import { Info, Package, ShoppingCart, Loader2 } from 'lucide-react'
import { Drawer } from './drawer'
import { EmptyState } from '@/components/shared/EmptyState'
import {
  listSupplierProducts,
  listSupplierPurchases,
  type SupplierProductItem,
  type SupplierPurchasesResponse,
  type SupplierRow,
} from '@/lib/suppliers-api'
import { toPersianDigits, formatToman } from '@/lib/format'
import { toJalaliDisplay } from '@/lib/jalali'

type Tab = 'info' | 'products' | 'purchases'

const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: 'info', label: 'اطلاعات', icon: <Info className="w-4 h-4" /> },
  { key: 'products', label: 'محصولات', icon: <Package className="w-4 h-4" /> },
  { key: 'purchases', label: 'خریدها', icon: <ShoppingCart className="w-4 h-4" /> },
]

/**
 * G60-B — read-only supplier detail drawer: «اطلاعات» · «محصولات» · «خریدها».
 * Purchases totals are shown ONLY when data exists; both tabs have real empty
 * states. No create-purchase endpoint exists — nothing is invented here.
 */
export function SupplierDetailDrawer({
  supplier,
  onClose,
}: {
  supplier: SupplierRow | null
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>('info')
  const [products, setProducts] = useState<SupplierProductItem[] | null>(null)
  const [productsError, setProductsError] = useState<string | null>(null)
  const [purchases, setPurchases] = useState<SupplierPurchasesResponse | null>(null)
  const [purchasesError, setPurchasesError] = useState<string | null>(null)

  const loadProducts = useCallback(async () => {
    if (!supplier) return
    setProductsError(null)
    try {
      const res = await listSupplierProducts(supplier.id, 1, 50)
      setProducts(res.products || [])
    } catch (e: any) {
      setProductsError(e?.message || 'خطا در دریافت محصولات')
      setProducts(null)
    }
  }, [supplier])

  const loadPurchases = useCallback(async () => {
    if (!supplier) return
    setPurchasesError(null)
    try {
      const res = await listSupplierPurchases(supplier.id, 1, 50)
      setPurchases(res)
    } catch (e: any) {
      setPurchasesError(e?.message || 'خطا در دریافت خریدها')
      setPurchases(null)
    }
  }, [supplier])

  useEffect(() => {
    setTab('info')
    setProducts(null)
    setPurchases(null)
  }, [supplier?.id])

  useEffect(() => {
    if (tab === 'products') void loadProducts()
  }, [tab, loadProducts])

  useEffect(() => {
    if (tab === 'purchases') void loadPurchases()
  }, [tab, loadPurchases])

  if (!supplier) return null
  const totals = purchases?.totals
  const hasPurchases = !!totals && totals.purchase_count > 0

  return (
    <Drawer
      wide
      title={supplier.name}
      subtitle={
        supplier.deleted_at
          ? 'بایگانی‌شده'
          : supplier.is_active
            ? 'فعال'
            : 'غیرفعال'
      }
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                tab === t.key ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'info' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="نام" value={supplier.name} />
            <Field label="تلفن" value={supplier.phone} />
            <Field label="آدرس" value={supplier.address} full />
            <Field
              label="وضعیت"
              value={supplier.deleted_at ? 'بایگانی‌شده' : supplier.is_active ? 'فعال' : 'غیرفعال'}
            />
            <Field label="یادداشت" value={supplier.notes} full />
          </div>
        )}

        {tab === 'products' &&
          (productsError ? (
            <p className="text-sm text-rose-600">{productsError}</p>
          ) : products === null ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="محصولی به این تامین‌کننده متصل نیست"
              description="وقتی ردیف هزینهٔ محصولی به این تامین‌کننده متصل شود، این‌جا نمایش داده می‌شود."
              icon={<Package className="w-8 h-8 text-slate-400" />}
            />
          ) : (
            <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
              {products.map((p) => (
                <li
                  key={p.product_id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 bg-white"
                >
                  <span className="text-sm text-slate-700 truncate">{p.title || 'بدون عنوان'}</span>
                  <span dir="ltr" className="text-[11px] text-slate-400 shrink-0">
                    {p.product_id}
                  </span>
                </li>
              ))}
            </ul>
          ))}

        {tab === 'purchases' &&
          (purchasesError ? (
            <p className="text-sm text-rose-600">{purchasesError}</p>
          ) : purchases === null ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            </div>
          ) : hasPurchases ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Stat label="تعداد خرید" value={`${toPersianDigits(totals.purchase_count)}`} />
                <Stat label="جمع تعداد اقلام" value={`${toPersianDigits(totals.total_quantity)}`} />
                <Stat label="جمع مبلغ (تومان)" value={formatToman(totals.total_amount_toman)} />
                <Stat
                  label="آخرین خرید"
                  value={totals.last_purchased_at ? toJalaliDisplay(totals.last_purchased_at) : '—'}
                />
              </div>
              <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                {purchases.purchases.map((pr) => (
                  <li
                    key={pr.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 bg-white"
                  >
                    <div className="min-w-0">
                      <p dir="ltr" className="text-xs text-slate-400 truncate">
                        {pr.variant_id}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {pr.purchased_at ? toJalaliDisplay(pr.purchased_at) : '—'}
                        {pr.invoice_no ? ` · فاکتور: ${pr.invoice_no}` : ''}
                      </p>
                    </div>
                    <div className="text-left shrink-0">
                      <p className="text-sm font-medium text-slate-700 tabular-nums">
                        {formatToman(pr.unit_cost_toman ?? 0)} تومان
                      </p>
                      <p className="text-[11px] text-slate-400">
                        تعداد {toPersianDigits(pr.quantity)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState
              title="رکورد خریدی ثبت نشده"
              description="سابقهٔ خرید این تامین‌کننده هنوز خالی است."
              icon={<ShoppingCart className="w-8 h-8 text-slate-400" />}
            />
          ))}
      </div>
    </Drawer>
  )
}

function Field({ label, value, full }: { label: string; value: string | null; full?: boolean }) {
  return (
    <div className={`${full ? 'sm:col-span-2' : ''}`}>
      <p className="text-xs text-slate-400 mb-1">{label}</p>
      <p className="text-sm text-slate-800 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
        {value || '—'}
      </p>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
      <p className="text-[11px] text-slate-400 mb-1">{label}</p>
      <p className="text-sm font-semibold text-slate-800 tabular-nums">{value}</p>
    </div>
  )
}