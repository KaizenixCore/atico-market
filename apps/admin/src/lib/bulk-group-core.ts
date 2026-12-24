/**
 * G61-S4c-B2e-9b — PURE helpers for the bulk page's group operations.
 *
 * Zero @/ aliases → unit-testable with plain tsc (same toolchain as
 * bulk-table-core). The operations themselves reuse the EXACT products-page
 * API (updateProductStatus / deleteProduct / restoreProduct /
 * permanentlyDeleteProduct + runBulkWithConcurrency) — nothing in this module
 * calls them, so no parallel business logic exists.
 */
import type { BulkPatch } from './bulk-table-core';

export interface SelectionState {
  allSelected: boolean;
  someSelected: boolean;
  indeterminate: boolean;
}

/** Header-checkbox state for the CURRENT page (three states). */
export function selectionState(
  selectedIds: ReadonlySet<string>,
  pageIds: string[]
): SelectionState {
  const pageSet = new Set(pageIds);
  const selectedOnPage = pageIds.filter((id) => selectedIds.has(id)).length;
  const allSelected = pageIds.length > 0 && selectedOnPage === pageIds.length;
  const someSelected = selectedOnPage > 0 && !allSelected;
  return { allSelected, someSelected, indeterminate: someSelected };
}

export interface BulkGroupFailure {
  id: string;
  name: string;
  error: string;
}

/** «X موفق / Y ناموفق» — the final summary after a group operation. */
export function summarizeBulkOutcome(succeeded: number, failed: number): string {
  return `${succeeded} موفق / ${failed} ناموفق`;
}

/** «حذف «نام» ممکن نیست: <پیام بکاند>» — verbatim backend reason. */
export function formatGroupGuardFailure(name: string, error: string): string {
  return `حذف «${name}» ممکن نیست: ${error || 'خطای نامشخص'}`;
}

/** Dirty guard for group ops: any selected row with unsaved changes → warning. */
export function dirtySelectedWarning(
  selectedIds: ReadonlySet<string>,
  patches: Record<string, BulkPatch>
): string | null {
  for (const id of selectedIds) {
    const p = patches[id];
    if (p && Object.keys(p).length > 0) {
      return 'اول ذخیره یا لغو کنید — ردیف‌های انتخاب‌شده تغییرات ذخیره‌نشده دارند';
    }
  }
  return null;
}

/** Dirty guard for navigation (page / page-size / filter change). */
export function shouldWarnOnNav(dirtyCount: number): boolean {
  return dirtyCount > 0;
}