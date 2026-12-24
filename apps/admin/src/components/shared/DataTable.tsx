import React from 'react';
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
import { ChevronRight, ChevronLeft, ChevronsRight, ChevronsLeft, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toPersianDigits } from '@/lib/format';
import { buildPageItems, clampPageIndex } from '@/lib/pagination';

/**
 * G29 §4 — opt-in row selection. Kept optional so the shared DataTable stays
 * backwards compatible with every other page that renders it (customers…).
 * Selection is stored by row id (`Set<string>`), never by index, so it stays
 * valid across pages/filters.
 */
export interface DataTableSelection<TData> {
  selectedIds: Set<string>;
  getRowId: (row: TData) => string;
  /** aria-label for a single row checkbox */
  getRowLabel: (row: TData) => string;
  onToggleRow: (id: string) => void;
  /** header checkbox = "every row of THIS page" (never global) */
  onTogglePage: (ids: string[], select: boolean) => void;
  onShiftToggleRow?: (id: string) => void;
}

interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData>[];
  isLoading?: boolean;
  emptyMessage?: string;
  pageSize?: number;
  showPagination?: boolean;
  className?: string;
  onRowClick?: (row: TData) => void;
  /** G29 §1-3/§6 — controlled page index (URL sync + clamp outside). */
  pageIndex?: number;
  onPageIndexChange?: (pageIndex: number) => void;
  /**
   * G29 §2 — real total from the server. Falls back to `data.length`
   * (client-side paging) when not provided.
   */
  totalCount?: number;
  /** G29 §4 — opt-in checkbox column. */
  selection?: DataTableSelection<TData>;
  /** G29 §6 — controlled sorting so the page can mirror it in the URL. */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  /**
   * G33 — rows-per-page select (mirrors the G32-Fix2 orders pattern: options
   * 10/20/50/100/1000 next to the pagination). Rendered only when provided, so
   * every other DataTable page (customers…) keeps its current footer untouched.
   */
  onPageSizeChange?: (pageSize: number) => void;
  /** G33 — `id`/`htmlFor` of the page-size select (unique per page). */
  pageSizeSelectId?: string;
}

export function DataTable<TData>({
  data,
  columns,
  isLoading = false,
  emptyMessage = 'هیچ موردی یافت نشد',
  pageSize = 10,
  showPagination = true,
  className,
  onRowClick,
  pageIndex: pageIndexProp,
  onPageIndexChange,
  totalCount,
  selection,
  sorting: sortingProp,
  onSortingChange,
  onPageSizeChange,
  pageSizeSelectId,
}: DataTableProps<TData>) {
  const [sortingState, setSortingState] = React.useState<SortingState>([]);
  const sorting = sortingProp ?? sortingState;
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [pageIndexState, setPageIndexState] = React.useState(0);
  const pageIndex = pageIndexProp ?? pageIndexState;

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    // G29 §1-3/§6 — the page index is owned by the URL. TanStack's default
    // `autoResetPageIndex` silently jumps back to page 0 whenever the `data`
    // reference changes (i.e. right after the first fetch of a fresh mount),
    // which used to wipe `?page=3` on F5 / Back. Resets are done explicitly
    // instead: filter/search/sort → URL drops `page`; out-of-range → clamp.
    autoResetPageIndex: false,
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      if (onSortingChange) onSortingChange(next as SortingState);
      else setSortingState(next as SortingState);
      // G29 §1-4 — a new sort order means the old page number is meaningless
      setPageIndex(0);
    },
    onColumnFiltersChange: setColumnFilters,
    state: {
      sorting,
      columnFilters,
      pagination: { pageIndex, pageSize },
    },
    onPaginationChange: (updater) => {
      const current = { pageIndex, pageSize };
      const next = typeof updater === 'function' ? updater(current) : updater;
      setPageIndex(next.pageIndex);
    },
  });

  // G29 §1-3 — `totalPages` comes from the SERVER count, never from the
  // length of the currently loaded page array.
  const effectiveTotal = totalCount === undefined ? data.length : totalCount;
  const clientPageCount = table.getPageCount();
  const serverPageCount = effectiveTotal > 0 ? Math.max(1, Math.ceil(effectiveTotal / pageSize)) : 0;
  const totalPages = totalCount === undefined ? clientPageCount : serverPageCount;

  const setPageIndex = React.useCallback(
    (next: number) => {
      const clamped = clampPageIndex(next, totalPages > 0 ? totalPages : 1);
      if (pageIndexProp === undefined) setPageIndexState(clamped);
      onPageIndexChange?.(clamped);
    },
    [onPageIndexChange, pageIndexProp, totalPages]
  );

  // G29 §1-3 — if the current page no longer exists (bulk delete, filter,
  // search) fall back to the last valid page instead of an empty table.
  // Only runs once the data source has settled: while `isLoading` is true
  // totalPages is not trustworthy yet, so a `?page=3` URL must NOT be
  // clobbered to page 0 before the first response arrives.
  React.useEffect(() => {
    if (isLoading) return;
    if (totalPages > 0 && pageIndex > totalPages - 1) {
      setPageIndex(totalPages - 1);
    } else if (totalPages === 0 && pageIndex !== 0) {
      setPageIndex(0);
    }
  }, [pageIndex, totalPages, isLoading, setPageIndex]);

  // ── G29 §4 — selection (current page scope only) ───────────────────────
  const pageRows = table.getRowModel().rows;
  const pageIds = React.useMemo(
    () => (selection ? pageRows.map((row) => selection.getRowId(row.original)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selection, pageRows]
  );
  const selectedOnPage = selection ? pageIds.filter((id) => selection.selectedIds.has(id)).length : 0;
  const allPageSelected = pageIds.length > 0 && selectedOnPage === pageIds.length;
  const somePageSelected = selectedOnPage > 0 && !allPageSelected;
  const headerCheckboxRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (headerCheckboxRef.current) headerCheckboxRef.current.indeterminate = somePageSelected;
  }, [somePageSelected]);

  const colSpan = columns.length + (selection ? 1 : 0);

  return (
    <div className={cn('w-full', className)}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-right">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-slate-100">
                {selection && (
                  <th key="select-all" className="px-4 py-3 w-10">
                    <label className="inline-flex items-center justify-center min-w-9 min-h-9 cursor-pointer">
                      <input
                        ref={headerCheckboxRef}
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={(e) => selection.onTogglePage(pageIds, e.target.checked)}
                        data-testid="products-select-all-page"
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        aria-label="انتخاب همهٔ ردیف‌های این صفحه"
                      />
                    </label>
                  </th>
                )}
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide text-right whitespace-nowrap"
                  >
                    {header.isPlaceholder ? null : (
                      <div
                        className={cn(
                          'flex items-center gap-1 justify-end',
                          header.column.getCanSort() && 'cursor-pointer select-none hover:text-slate-700'
                        )}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && (
                          <span className="text-slate-400">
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
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: pageSize }).map((_, i) => (
                <tr key={i} className="border-b border-slate-50">
                  {selection && <td key="sel" className="px-4 py-3" />}
                  {columns.map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-slate-100 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td
                  colSpan={colSpan}
                  className="px-4 py-12 text-center text-slate-500"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => {
                const rowId = selection ? selection.getRowId(row.original) : row.id;
                const isSelected = selection ? selection.selectedIds.has(rowId) : false;
                return (
                  <tr
                    key={row.id}
                    onClick={() => onRowClick?.(row.original)}
                    className={cn(
                      'border-b border-slate-50 transition-colors',
                      isSelected && 'bg-indigo-50/40',
                      onRowClick
                        ? 'cursor-pointer hover:bg-indigo-50/60'
                        : 'hover:bg-slate-50/70'
                    )}
                  >
                    {selection && (
                      <td
                        className="px-4 py-3 w-10"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <label className="inline-flex items-center justify-center min-w-9 min-h-9 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onClick={(e) => {
                              // the checkbox must never navigate to the product page
                              e.stopPropagation();
                              if (e.shiftKey && selection.onShiftToggleRow) {
                                // G29 §4 — shift+click selects the whole range;
                                // preventDefault also suppresses the change event
                                // (and the onKeyDown shim below is not needed).
                                e.preventDefault();
                                selection.onShiftToggleRow(rowId);
                              }
                            }}
                            onChange={() => selection.onToggleRow(rowId)}
                            onKeyDown={(e) => {
                              if (e.shiftKey && e.key === ' ') {
                                e.preventDefault();
                                selection.onShiftToggleRow?.(rowId);
                              }
                            }}
                            data-row-checkbox={rowId}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            aria-label={selection.getRowLabel(row.original)}
                          />
                        </label>
                      </td>
                    )}
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-4 py-3"
                        onClick={
                          cell.column.id === 'actions'
                            ? (e) => e.stopPropagation()
                            : undefined
                        }
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showPagination && totalPages > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-100">
          <div className="flex items-center gap-3">
            {/* G33 — «ردیف در صفحه» select, same pattern as the G32-Fix2 orders
                table: options 10/20/50/100/1000 next to the pagination. */}
            {onPageSizeChange && pageSizeSelectId && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor={pageSizeSelectId}
                  className="text-xs text-slate-500 whitespace-nowrap"
                >
                  ردیف در صفحه
                </label>
                <select
                  id={pageSizeSelectId}
                  value={pageSize}
                  onChange={(e) => onPageSizeChange(Number(e.target.value))}
                  data-testid={`${pageSizeSelectId}-select`}
                  className="text-xs border border-slate-200 rounded-lg bg-white px-2 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {[10, 20, 50, 100, 1000].map((size) => (
                    <option key={size} value={size}>{toPersianDigits(size)}</option>
                  ))}
                </select>
              </div>
            )}
            <p className="text-xs text-slate-500" data-testid="table-summary">
              نمایش {toPersianDigits(pageIndex * pageSize + 1)} تا{' '}
              {toPersianDigits(Math.min((pageIndex + 1) * pageSize, effectiveTotal))}{' '}
              از {toPersianDigits(effectiveTotal)} مورد
            </p>
          </div>

          <nav className="flex items-center gap-1" aria-label="صفحه‌بندی">
            <button
              type="button"
              onClick={() => setPageIndex(0)}
              disabled={pageIndex === 0}
              aria-disabled={pageIndex === 0}
              aria-label="اولین صفحه"
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsRight className="w-4 h-4 text-slate-600" />
            </button>
            <button
              type="button"
              onClick={() => setPageIndex(pageIndex - 1)}
              disabled={pageIndex === 0}
              aria-disabled={pageIndex === 0}
              aria-label="صفحهٔ قبلی"
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>

            <div className="flex items-center gap-1 px-2" data-testid="page-numbers">
              {/* G29 §1-1/1-2 — deterministic window (never duplicated, always
                  ascending, current page always present) rendered with stable
                  keys: `page-N` for numbers, `gap-start`/`gap-end` for the
                  ellipsis separators. */}
              {buildPageItems(pageIndex, totalPages, 5).map((item) =>
                item.type === 'gap' ? (
                  <span
                    key={item.key}
                    className="w-7 h-7 flex items-center justify-center text-xs text-slate-400 select-none"
                    aria-hidden="true"
                    data-testid={item.key}
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={`page-${item.page}`}
                    type="button"
                    onClick={() => setPageIndex(item.page - 1)}
                    aria-current={item.page - 1 === pageIndex ? 'page' : undefined}
                    aria-label={`صفحهٔ ${toPersianDigits(item.page)}`}
                    data-page={item.page}
                    className={cn(
                      'w-7 h-7 text-xs rounded-lg font-medium transition-colors',
                      item.page - 1 === pageIndex
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    )}
                  >
                    {toPersianDigits(item.page)}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              onClick={() => setPageIndex(pageIndex + 1)}
              disabled={pageIndex >= totalPages - 1}
              aria-disabled={pageIndex >= totalPages - 1}
              aria-label="صفحهٔ بعدی"
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <button
              type="button"
              onClick={() => setPageIndex(totalPages - 1)}
              disabled={pageIndex >= totalPages - 1}
              aria-disabled={pageIndex >= totalPages - 1}
              aria-label="آخرین صفحه"
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronsLeft className="w-4 h-4 text-slate-600" />
            </button>
          </nav>
        </div>
      )}
    </div>
  );
}
