import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
} from '@tanstack/react-table';
import {
  Eye,
  Truck,
  MoreHorizontal,
  ChevronRight,
  ChevronLeft,
  ChevronsRight,
  ChevronsLeft,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ShoppingCart,
  AlertTriangle,
  RefreshCw,
  Search,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  toPersianDigits,
  formatCurrency,
  formatPersianDateTime,
} from '@/lib/format';
import {
  getPaymentStatusFa,
  getOrderStatusFa,
  statusBadgeClasses,
} from '@/lib/order-status';
import type { MedusaOrder } from '@/types/medusa';

// ─── Skeleton Row ────────────────────────────────────────────────────────────

function SkeletonRow({ columns }: { columns: number }) {
  return (
    <tr className="border-b border-slate-50">
      {Array.from({ length: columns }).map((_, j) => (
        <td key={j} className="px-4 py-3">
          <div className="h-5 bg-slate-100 rounded animate-pulse" />
        </td>
      ))}
    </tr>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function TableEmptyState() {
  return (
    <tr>
      <td colSpan={100} className="px-4 py-16 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center">
            <ShoppingCart className="w-7 h-7 text-slate-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700">سفارشی یافت نشد</p>
            <p className="text-xs text-slate-400 mt-1">هنوز هیچ سفارشی ثبت نشده است.</p>
          </div>
        </div>
      </td>
    </tr>
  );
}

// ─── Actions Dropdown ────────────────────────────────────────────────────────

interface OrderActionsMenuProps {
  order: MedusaOrder;
  onNavigate: (order: MedusaOrder) => void;
  onSoftDelete?: (order: MedusaOrder) => void;
  onRestore?: (order: MedusaOrder) => void;
  onPermanentDelete?: (order: MedusaOrder) => void;
  deleted?: boolean;
}

function OrderActionsMenu({ order, onNavigate, onSoftDelete, onRestore, onPermanentDelete, deleted }: OrderActionsMenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex justify-center" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => setOpen(!open)}
        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        aria-label="عملیات"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-1/2 -translate-x-1/2 top-8 w-44 bg-white rounded-xl shadow-lg border border-slate-100 z-20 overflow-hidden">
            <div className="p-1">
              <button
                onClick={() => {
                  setOpen(false);
                  onNavigate(order);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-slate-400" />مشاهده جزئیات
              </button>
              {deleted ? (
                <>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(false);
                      onRestore?.(order);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
                    بازیابی
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(false);
                      onPermanentDelete?.(order);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    حذف دائمی
                  </button>
                </>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                    onSoftDelete?.(order);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  حذف
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Truck className="w-3.5 h-3.5 text-slate-400" />
                ثبت ارسال
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Table Component ─────────────────────────────────────────────────────────

interface OrdersTableSelection {
  selectedIds: Set<string>;
  getRowId: (order: MedusaOrder) => string;
  getRowLabel: (order: MedusaOrder) => string;
  onToggleRow: (id: string) => void;
  onTogglePage: (ids: string[], select: boolean) => void;
  onShiftToggleRow?: (id: string) => void;
}

interface OrdersTableProps {
  data: MedusaOrder[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  pageSize?: number;
  className?: string;
  /** G32 — opt-in row selection (bulk ops). */
  selection?: OrdersTableSelection;
  /** G32 — 'deleted' renders restore/permanent actions instead of delete. */
  deleted?: boolean;
  onSoftDelete?: (order: MedusaOrder) => void;
  onRestore?: (order: MedusaOrder) => void;
  onPermanentDelete?: (order: MedusaOrder) => void;
  /** G32-Fix2 — page-size select in the footer. */
  onPageSizeChange?: (pageSize: number) => void;
}

export function OrdersTable({
  data,
  isLoading = false,
  error = null,
  onRetry,
  pageSize = 10,
  className,
  selection,
  deleted = false,
  onSoftDelete,
  onRestore,
  onPermanentDelete,
  onPageSizeChange,
}: OrdersTableProps) {
  const navigate = useNavigate();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const handleRowClick = (order: MedusaOrder) => {
    navigate(`/orders/${order.id}`);
  };

  const columns = React.useMemo<ColumnDef<MedusaOrder>[]>(
    () => [
      ...(selection
        ? [
            {
              id: 'select',
              header: '',
              enableSorting: false,
              cell: ({ row }: { row: { original: MedusaOrder } }) => {
                const order = row.original;
                const rowId = selection.getRowId(order);
                const checked = selection.selectedIds.has(rowId);
                return (
                  <label
                    className="inline-flex items-center justify-center min-w-9 min-h-9 cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        e.stopPropagation();
                        selection.onToggleRow(rowId);
                      }}
                      data-testid={`order-select-${rowId}`}
                      aria-label={selection.getRowLabel(order)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </label>
                );
              },
            } as ColumnDef<MedusaOrder>,
          ]
        : []),
      {
        id: 'display_id',
        accessorKey: 'display_id',
        header: 'شماره سفارش',
        enableSorting: true,
        cell: ({ row }: { row: { original: MedusaOrder } }) => {
          const order = row.original;
          return (
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/orders/${order.id}`);
              }}
              className="text-sm font-bold text-indigo-600 hover:text-indigo-800 hover:underline tabular-nums transition-colors"
            >
              #{toPersianDigits(order.display_id ?? order.id.slice(0, 8))}
            </button>
          );
        },
        meta: { className: 'w-28' },
      },
      {
        id: 'customer',
        header: 'مشتری',
        enableSorting: false,
        cell: ({ row }: { row: { original: MedusaOrder } }) => {
          const order = row.original;
          const customer = order.customer;
          const name =
            customer?.first_name && customer?.last_name
              ? `${customer.first_name} ${customer.last_name}`
              : null;
          return (
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate">
                {name || order.email || 'مشتری مهمان'}
              </p>
              {name && order.email && (
                <p className="text-xs text-slate-400 mt-0.5 truncate direction-ltr text-left">
                  {order.email}
                </p>
              )}
            </div>
          );
        },
        meta: { className: 'w-48' },
      },
      {
        id: 'created_at',
        accessorKey: 'created_at',
        header: 'تاریخ و ساعت',
        enableSorting: true,
        cell: ({ row }: { row: { original: MedusaOrder } }) => {
          const order = row.original;
          return (
            <span className="text-xs text-slate-600 whitespace-nowrap">
              {formatPersianDateTime(order.created_at)}
            </span>
          );
        },
        meta: { className: 'w-44' },
      },
      {
        id: 'payment_status',
        accessorKey: 'payment_status',
        header: 'وضعیت پرداخت',
        enableSorting: true,
        cell: ({ row }: { row: { original: MedusaOrder } }) => {
          const order = row.original;
          const { label, color } = getPaymentStatusFa(order.payment_status);
          return (
            <span
              className={cn(
                'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap',
                statusBadgeClasses(color)
              )}
            >
              {label}
            </span>
          );
        },
        meta: { className: 'w-32' },
      },
      {
        id: 'order_status',
        header: 'وضعیت سفارش',
        enableSorting: false,
        cell: ({ row }: { row: { original: MedusaOrder } }) => {
          const order = row.original;
          const statusKey =
            (order as any)?.metadata?.display_status || order.status || 'pending';
          const { label, color } = getOrderStatusFa(statusKey);
          return (
            <span
              className={cn(
                'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap',
                statusBadgeClasses(color)
              )}
            >
              {label}
            </span>
          );
        },
        meta: { className: 'w-32' },
      },
      {
        id: 'total',
        accessorKey: 'total',
        header: 'مبلغ',
        enableSorting: true,
        cell: ({ row }: { row: { original: MedusaOrder } }) => {
          const order = row.original;
          return (
            <span className="text-sm font-semibold text-slate-800 tabular-nums whitespace-nowrap">
              {formatCurrency(order.total, order.currency_code)}
            </span>
          );
        },
        meta: { className: 'w-32 text-left' },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }: { row: { original: MedusaOrder } }) => (
          <OrderActionsMenu
            order={row.original}
            onNavigate={handleRowClick}
            deleted={deleted}
            onSoftDelete={onSoftDelete}
            onRestore={onRestore}
            onPermanentDelete={onPermanentDelete}
          />
        ),
        meta: { className: 'w-16' },
      },
    ],
    [navigate, selection, deleted, onSoftDelete, onRestore, onPermanentDelete]
  );

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    state: {
      sorting,
      columnFilters,
      globalFilter,
    },
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: 'includesString',
    initialState: {
      pagination: { pageSize },
    },
  });

  // G32 — selection (current page scope only, like the Products DataTable)
  const pageRows = table.getRowModel().rows;
  const pageIds = React.useMemo(
    () => (selection ? pageRows.map((row) => selection.getRowId(row.original)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selection, pageRows]
  );
  const selectedOnPage = selection ? pageIds.filter((id) => selection.selectedIds.has(id)).length : 0;
  const allPageSelected = pageIds.length > 0 && selectedOnPage === pageIds.length

  // ─── Error State ─────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <div className="w-16 h-16 bg-rose-50 rounded-2xl flex items-center justify-center mb-4">
          <AlertTriangle className="w-8 h-8 text-rose-500" />
        </div>
        <h3 className="text-base font-semibold text-slate-700 mb-1">خطا در بارگذاری سفارش‌ها</h3>
        <p className="text-sm text-slate-500 max-w-xs mb-4">{error}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            تلاش مجدد
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={cn('bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden', className)}>
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-800">لیست سفارش‌ها</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {toPersianDigits(data.length)} سفارش ثبت شده
          </p>
        </div>
        <div className="relative w-full sm:w-56">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="جستجوی سفارش..."
            className="w-full pr-9 pl-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-indigo-300 focus:ring-1 focus:ring-indigo-200 transition-colors placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-slate-100 bg-slate-50/80">
                {selection && (
                  <th key="select-all" className="px-4 py-3.5 w-10">
                    <label
                      className="inline-flex items-center justify-center min-w-9 min-h-9 cursor-pointer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={(e) => selection.onTogglePage(pageIds, e.target.checked)}
                        data-testid="orders-select-all-page"
                        aria-label="انتخاب همهٔ ردیف‌های این صفحه"
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </label>
                  </th>
                )}
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className={cn(
                      'px-4 py-3.5 text-xs font-semibold text-slate-500 whitespace-nowrap select-none',
                      header.column.getCanSort() &&
                        'cursor-pointer hover:text-slate-700'
                    )}
                    onClick={header.column.getToggleSortingHandler()}
                    style={{ width: (header.column.columnDef.meta as any)?.className?.includes('w-') ? undefined : undefined }}
                  >
                    <div className="flex items-center gap-1.5 justify-start">
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                      {header.column.getCanSort() && (
                        <span className="text-slate-300 shrink-0">
                          {header.column.getIsSorted() === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : header.column.getIsSorted() === 'desc' ? (
                            <ArrowDown className="w-3 h-3" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: Math.min(pageSize, 5) }).map((_, i) => (
                <SkeletonRow key={i} columns={columns.length} />
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <TableEmptyState />
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => handleRowClick(row.original)}
                  className="border-b border-slate-50 transition-colors cursor-pointer hover:bg-indigo-50/40 group"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="px-4 py-3.5 align-middle"
                      onClick={
                        cell.column.id === 'actions' || cell.column.id === 'select'
                          ? (e) => e.stopPropagation()
                          : undefined
                      }
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {data.length > 0 && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <label
              htmlFor="orders-page-size"
              className="text-xs text-slate-500 whitespace-nowrap"
            >
              ردیف در صفحه
            </label>
            <select
              id="orders-page-size"
              value={pageSize}
              onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
              data-testid="orders-page-size-select"
              className="text-xs border border-slate-200 rounded-lg bg-white px-2 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {[10, 20, 50, 100, 1000].map((size) => (
                <option key={size} value={size}>{toPersianDigits(size)}</option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500">
            نمایش{' '}
            {toPersianDigits(
              table.getState().pagination.pageIndex * pageSize + 1
            )}{' '}
            تا{' '}
            {toPersianDigits(
              Math.min(
                (table.getState().pagination.pageIndex + 1) * pageSize,
                data.length
              )
            )}{' '}
            از {toPersianDigits(data.length)} مورد
          </p>

          <div className="flex items-center gap-1">
            <button
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="اولین صفحه"
            >
              <ChevronsRight className="w-4 h-4 text-slate-600" />
            </button>
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="صفحه قبل"
            >
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>

            <div className="flex items-center gap-1 px-2">
              {(() => {
                const totalPages = table.getPageCount();
                const currentPage = table.getState().pagination.pageIndex;
                const maxVisible = 5;
                let pages: number[] = [];

                if (totalPages <= maxVisible) {
                  pages = Array.from({ length: totalPages }, (_, i) => i);
                } else {
                  let start = Math.max(0, currentPage - Math.floor(maxVisible / 2));
                  let end = start + maxVisible;
                  if (end > totalPages) {
                    end = totalPages;
                    start = end - maxVisible;
                  }
                  pages = Array.from({ length: maxVisible }, (_, i) => start + i);
                }

                return pages.map((pageNum) => (
                  <button
                    key={pageNum}
                    onClick={() => table.setPageIndex(pageNum)}
                    className={cn(
                      'w-7 h-7 text-xs rounded-lg font-medium transition-colors',
                      currentPage === pageNum
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {toPersianDigits(pageNum + 1)}
                  </button>
                ));
              })()}
            </div>

            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="صفحه بعد"
            >
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <button
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="آخرین صفحه"
            >
              <ChevronsLeft className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}