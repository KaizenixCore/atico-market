import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ColumnDef, createColumnHelper } from '@tanstack/react-table';
import {
  MoreHorizontal, Edit, Trash2, Eye, Package,
  AlertCircle, Infinity, Layers3, RotateCcw,
} from 'lucide-react';
import { DataTable, type DataTableSelection } from '@/components/shared/DataTable';
import { ProductStatusBadge } from './ProductStatusBadge';
import { cn } from '@/lib/utils';
import { formatCurrency, formatDate, toPersianDigits } from '@/lib/format';
import type { SortingState } from '@tanstack/react-table';
import type { MedusaProduct, MedusaVariant, MedusaPrice } from '@/types/medusa';

interface ProductsTableProps {
  products: MedusaProduct[];
  isLoading?: boolean;
  onDelete?: (product: MedusaProduct) => void;
  /**
   * G30 — «حذف‌شده‌ها» tab only: when provided, the row menu offers
   * «بازیابی» (restore, `deleted_at = NULL`) and no longer offers «حذف».
   * Left undefined on the «فعال» tab, so that tab renders exactly as before.
   */
  onRestore?: (product: MedusaProduct) => void;
  /**
   * G31 — «حذف دائمی»: also only on the «حذف‌شده‌ها» tab. Irreversible purge,
   * allowed by the backend only for products with no order references.
   */
  onPermanentDelete?: (product: MedusaProduct) => void;
  /** G29 §2 — real total from the server (drives totalPages + the summary). */
  totalCount?: number;
  /** G29 §6 — controlled page index so the URL stays the source of truth. */
  pageIndex?: number;
  onPageIndexChange?: (pageIndex: number) => void;
  /** G29 §6 — controlled sorting (mirrored in `?sort=`). */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  /** G29 §4 — opt-in row selection. */
  selection?: DataTableSelection<MedusaProduct>;
  /**
   * G33 — rows per page for the «ردیف در صفحه» select (mirrors the G32-Fix2
   * orders pattern). Defaults to 10 — the select only offers 10/20/50/100/1000,
   * so the previous hardcoded 8 cannot stay a default.
   */
  pageSize?: number;
  /** G33 — fired when the select picks a new size (the page resets to page 1). */
  onPageSizeChange?: (pageSize: number) => void;
}

const columnHelper = createColumnHelper<MedusaProduct>();

function ProductActionsMenu({
  product,
  onDelete,
  onRestore,
  onPermanentDelete,
}: {
  product: MedusaProduct;
  onDelete?: (p: MedusaProduct) => void;
  /** G30 — present on the «حذف‌شده‌ها» tab (replaces «حذف»). */
  onRestore?: (p: MedusaProduct) => void;
  /** G31 — present on the «حذف‌شده‌ها» tab only. */
  onPermanentDelete?: (p: MedusaProduct) => void;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 160);
    }
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className={cn(
            'absolute left-0 w-44 bg-white rounded-xl shadow-lg border border-slate-100 z-20 overflow-hidden',
            dropUp ? 'bottom-8' : 'top-8'
          )}>
            <div className="p-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/products/${product.id}`);
                  setOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                مشاهده
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/products/${product.id}/edit`);
                  setOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Edit className="w-3.5 h-3.5 text-slate-400" />
                ویرایش
              </button>
            </div>
            <div className="border-t border-slate-100 p-1">
              {/* G30/G31 — «حذف‌شده‌ها» tab: the row offers «بازیابی» (and, for
                  products with no order references, «حذف دائمی») instead of the
                  soft «حذف» of the active tab. */}
              {onRestore ? (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRestore(product);
                      setOpen(false);
                    }}
                    data-testid="product-restore-action"
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    بازیابی
                  </button>
                  {onPermanentDelete && (
                    <>
                      <div className="border-t border-slate-100 my-1" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onPermanentDelete(product);
                          setOpen(false);
                        }}
                        data-testid="product-permanent-delete-action"
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        حذف دائمی
                      </button>
                    </>
                  )}
                </>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete?.(product);
                    setOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Extract total available quantity from a variant's inventory location_levels. */
function getVariantQuantity(v: MedusaVariant): number {
  const items = v.inventory_items || [];
  let total = 0;
  for (const item of items) {
    const levels = item?.inventory?.location_levels || [];
    for (const level of levels) {
      total += Number(level?.stocked_quantity || 0) - Number(level?.reserved_quantity || 0);
    }
  }
  return total;
}

function getInventoryInfo(product: MedusaProduct) {
  const variants = product.variants || [];
  if (variants.length === 0) return { label: 'بدون واریانت', type: 'no-variant' as const, quantity: 0 };
  const managesInventory = variants.some((v) => v.manage_inventory === true);
  const totalQuantity = variants.reduce((sum, v) => sum + getVariantQuantity(v), 0);
  const allowsBackorder = variants.some((v) => v.allow_backorder === true);
  if (!managesInventory) return { label: 'نامحدود', type: 'unlimited' as const, quantity: totalQuantity };
  if (totalQuantity <= 0) {
    if (allowsBackorder) return { label: 'پیش‌سفارش', type: 'backorder' as const, quantity: 0 };
    return { label: 'ناموجود', type: 'out' as const, quantity: 0 };
  }
  if (totalQuantity <= 5) return { label: `${toPersianDigits(totalQuantity)} عدد`, type: 'low' as const, quantity: totalQuantity };
  return { label: `${toPersianDigits(totalQuantity)} عدد`, type: 'available' as const, quantity: totalQuantity };
}

function InventoryBadge({ product }: { product: MedusaProduct }) {
  const info = getInventoryInfo(product);
  if (info.type === 'no-variant') return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-200">
      <Layers3 className="w-3 h-3" />بدون واریانت
    </span>
  );
  if (info.type === 'unlimited') return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
      <Infinity className="w-3 h-3" />نامحدود
    </span>
  );
  if (info.type === 'backorder') return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
      <AlertCircle className="w-3 h-3" />پیش‌سفارش
    </span>
  );
  if (info.type === 'out') return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">
      <AlertCircle className="w-3 h-3" />ناموجود
    </span>
  );
  if (info.type === 'low') return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
      <AlertCircle className="w-3 h-3" />{info.label}
    </span>
  );
  return <span className="text-xs font-medium text-slate-600">{info.label}</span>;
}

function getIrrPriceFromVariants(variants: MedusaVariant[]): MedusaPrice | null {
  const allPrices = variants.flatMap((v) => v.prices || []);
  if (allPrices.length === 0) return null;
  return allPrices.find((p) => p.currency_code?.toLowerCase() === 'irr') ||
    allPrices.find((p) => p.currency_code?.toLowerCase() === 'ir') || null;
}

function ProductPriceCell({ product }: { product: MedusaProduct }) {
  const variants = product.variants || [];
  if (variants.length === 0) return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-slate-400">—</span>
      <span className="text-xs text-slate-300">بدون واریانت</span>
    </div>
  );
  const irrPrice = getIrrPriceFromVariants(variants);
  if (!irrPrice) return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-amber-600 font-medium">قیمت تومان ندارد</span>
      <span className="text-xs text-slate-400">{toPersianDigits(variants.length)} واریانت</span>
    </div>
  );
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm font-medium text-slate-800 tabular-nums">
        {formatCurrency(irrPrice.amount, irrPrice.currency_code)}
      </span>
      {variants.length > 1 && (
        <span className="text-xs text-slate-400">{toPersianDigits(variants.length)} واریانت</span>
      )}
    </div>
  );
}

export function ProductsTable({
  products,
  isLoading = false,
  onDelete,
  onRestore,
  onPermanentDelete,
  totalCount,
  pageIndex,
  onPageIndexChange,
  sorting,
  onSortingChange,
  selection,
  pageSize = 10,
  onPageSizeChange,
}: ProductsTableProps) {
  const navigate = useNavigate();

  const columns = React.useMemo<ColumnDef<MedusaProduct>[]>(() => [
    columnHelper.accessor('thumbnail', {
      header: 'محصول',
      cell: (info) => {
        const product = info.row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
              {product.thumbnail ? (
                <img src={product.thumbnail} alt={product.title}
                  className="w-full h-full object-cover"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Package className="w-5 h-5 text-slate-400" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate max-w-48">{product.title}</p>
              {product.subtitle && (
                <p className="text-xs text-slate-400 truncate max-w-48">{product.subtitle}</p>
              )}
            </div>
          </div>
        );
      },
      enableSorting: false,
    }) as ColumnDef<MedusaProduct>,

    columnHelper.accessor('handle', {
      header: 'شناسه',
      cell: (info) => (
        <span className="text-xs text-slate-500 font-mono bg-slate-50 px-2 py-0.5 rounded">
          {info.getValue()}
        </span>
      ),
      enableSorting: false,
    }) as ColumnDef<MedusaProduct>,

    columnHelper.accessor('status', {
      header: 'وضعیت',
      cell: (info) => <ProductStatusBadge status={info.getValue()} />,
    }) as ColumnDef<MedusaProduct>,

    columnHelper.display({
      id: 'inventory',
      header: 'موجودی',
      cell: (info) => <InventoryBadge product={info.row.original} />,
    }) as ColumnDef<MedusaProduct>,

    columnHelper.display({
      id: 'price',
      header: 'قیمت',
      cell: (info) => <ProductPriceCell product={info.row.original} />,
    }) as ColumnDef<MedusaProduct>,

    columnHelper.accessor('created_at', {
      header: 'تاریخ',
      cell: (info) => (
        <span className="text-xs text-slate-500">{formatDate(info.getValue())}</span>
      ),
    }) as ColumnDef<MedusaProduct>,

    columnHelper.display({
      id: 'actions',
      header: '',
      cell: (info) => (
        <div className="flex justify-end">
          <ProductActionsMenu
            product={info.row.original}
            onDelete={onDelete}
            onRestore={onRestore}
            onPermanentDelete={onPermanentDelete}
          />
        </div>
      ),
    }) as ColumnDef<MedusaProduct>,
  ], [onDelete, onRestore, onPermanentDelete]);

  return (
    <DataTable
      data={products}
      columns={columns}
      isLoading={isLoading}
      emptyMessage="هیچ محصولی یافت نشد"
      pageSize={pageSize}
      onPageSizeChange={onPageSizeChange}
      pageSizeSelectId="products-page-size"
      onRowClick={(product) => navigate(`/products/${product.id}`)}
      totalCount={totalCount}
      pageIndex={pageIndex}
      onPageIndexChange={onPageIndexChange}
      sorting={sorting}
      onSortingChange={onSortingChange}
      selection={selection}
    />
  );
}
