/**
 * G61-S4c-A — design tokens for the bulk table (colors, spacing, radius, ring,
 * shadows) as CSS variables. The panel has NO dark mode today, so only a light
 * theme is defined (per spec: don't add a dark theme the panel doesn't have).
 */
export const BULK_THEME_CSS = `:root{
  --bulk-radius: 0.75rem;
  --bulk-ring: 2px;
  --bulk-cell-hover: rgba(99,102,241,.06);
  --bulk-cell-active: rgba(99,102,241,.10);
  --bulk-dirty-dot: #f59e0b;
  --bulk-error-dot: #f43f5e;
  --bulk-line: #e2e8f0;
}
.bulk-root{
  /* G61-S4c-B2C-1 — NO font-family here: the bulk page and every modal/popover
     MUST inherit the panel's own stack (index.css body: Vazirmatn, system-ui,
     -apple-system, sans-serif). Declaring 'Vazirmatn', ui-sans-serif, … here
     changed the fallback chain on machines/documents where the webfont is not
     loaded (Google Fonts CSS is blocked by the panel CSP: style-src 'self';
     font-src 'self' data:), which regressed Persian typography vs the rest of
     the panel. Size/line-height/colour only. */
  font-size:13px;line-height:1.6;color:#0f172a;
}
.bulk-root thead th{font-size:12px;font-weight:600;}
.bulk-root .b-chip{font-size:11px;font-weight:600;}
.bulk-backdrop{background:rgba(15,23,42,.45);backdrop-filter:blur(2px);}
.bulk-modal{animation:bulkIn .15s ease-out;}
@keyframes bulkIn{from{opacity:0;transform:scale(.98)}to{opacity:1;transform:none}}`;

/** Brand 2px focus ring for the roving-tabindex grid cells. */
export const CELL_FOCUS_RING = 'focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1';

/** Keyboard guide entries for the ⌨ popover. */
export const NAV_GUIDE: { keys: string; desc: string }[] = [
  { keys: '← → ↑ ↓', desc: 'جابه‌جایی سلول فعال (RTL)' },
  { keys: 'Enter / F2', desc: 'شروع ویرایش سلول' },
  { keys: 'Tab / Shift+Tab', desc: 'سلول قابل‌ویرایش بعدی / قبلی' },
  { keys: 'Enter (ویرایش)', desc: 'ثبت و یک ردیف پایین' },
  { keys: 'Shift+Enter', desc: 'ثبت و یک ردیف بالا' },
  { keys: 'Esc', desc: 'لغو ویرایش' },
  { keys: 'Ctrl+Z / Ctrl+Y', desc: 'undo / redo همین نشست' },
  { keys: 'Ctrl+D', desc: 'کپی سلول بالایی (fill-down)' },
  { keys: 'Ctrl+V', desc: 'چسباندن چندسلولی TSV' },
];