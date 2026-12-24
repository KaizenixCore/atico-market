/**
 * G61-S4c-B2d-B3 — PURE helpers for the Quick-Create product modal.
 * No React, no DOM mutation → fully unit-testable.
 */
import {
  buildSimpleProductPayload,
  type ProductPayloadDeps,
} from '../../../lib/products/build-product-payload';

/** Everything the Quick modal injects, so this module has no runtime imports. */
export interface QuickDeps extends ProductPayloadDeps {
  slugify: (text: string) => string;
}

/** Persian (۰-۹) & Arabic-Indic (٠-٩) digits → ASCII, keeps separators. */
export function toLatinDigits(input: string): string {
  return String(input ?? '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** Parse a price/qty typed with Persian digits and thousands separators. */
export function parseAmountToman(input: string): number {
  const latin = toLatinDigits(input).replace(/[^\d]/g, '');
  if (!latin) return 0;
  const n = Number(latin);
  return Number.isFinite(n) ? n : 0;
}

/** Live thousand-separated display for an amount input (keeps it ASCII). */
export function formatAmountToman(input: string): string {
  const latin = toLatinDigits(input).replace(/[^\d]/g, '');
  if (!latin) return '';
  return String(Number(latin)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * G61-S4c-B2e-8g — JSON-safety helpers for the quick modal.
 *
 * A DOM node or a synthetic Event can slip into the form/draft values when a
 * custom control forwards its element/event instead of a plain value. Plain
 * JSON.stringify then dies with «Converting circular structure to JSON» (the
 * node carries __reactFiber$… props that loop back on themselves) and the save
 * fails silently. These helpers sanitize the value at the stringify boundary
 * (and at the draft-store boundary), so no single bad control can crash the
 * modal again. Pure + platform-agnostic → unit-testable with plain tsc.
 */

/** True for anything that walks/talks like a DOM node (works without DOM globals). */
export function isDomNodeLike(v: unknown): boolean {
  if (typeof v !== 'object' || v === null) return false;
  if (typeof Node !== 'undefined' && v instanceof Node) return true;
  const o = v as Record<string, unknown>;
  // React 18/19 stamps DOM nodes with __reactFiber$… props — the report's marker.
  if (Object.keys(o).some((k) => k.startsWith('__reactFiber'))) return true;
  return typeof (o as { nodeType?: unknown }).nodeType === 'number' && typeof (o as { tagName?: unknown }).tagName === 'string';
}

/** True for a synthetic DOM Event (preventDefault + stopPropagation). */
export function isEventLike(v: unknown): boolean {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as { preventDefault?: unknown; stopPropagation?: unknown };
  return typeof o.preventDefault === 'function' && typeof o.stopPropagation === 'function';
}

/**
 * Deep-copy `value` into a JSON-safe structure:
 *   • DOM nodes      → their `.value` when primitive, else null
 *   • synthetic Events → null
 *   • Date           → ISO string
 *   • repeated / cyclic references → null (never recurses forever)
 *   • functions/symbols → dropped (undefined)
 * Never throws on any input.
 */
export function sanitizeForJson(value: unknown): unknown {
  const seen = new WeakSet<object>();
  const walk = (v: unknown): unknown => {
    if (v === null || v === undefined) return v;
    const t = typeof v;
    if (t === 'string' || t === 'number' || t === 'boolean') return v;
    if (v instanceof Date) return v.toISOString();
    if (t === 'function' || t === 'symbol') return undefined;
    if (typeof v !== 'object') return null;
    if (isEventLike(v) || isDomNodeLike(v)) {
      const pv = (v as { value?: unknown }).value;
      const pvt = typeof pv;
      return pvt === 'string' || pvt === 'number' || pvt === 'boolean' ? pv : null;
    }
    if (seen.has(v)) return null; // circular reference
    seen.add(v);
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      for (const item of v) {
        const s = walk(item);
        if (s !== undefined) out.push(s);
      }
      return out;
    }
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v)) {
      const s = walk((v as Record<string, unknown>)[key]);
      if (s !== undefined) out[key] = s;
    }
    return out;
  };
  return walk(value);
}

/**
 * JSON.stringify that can never throw: never fails on DOM nodes, Events or
 * circular references (sanitized first; a defensive catch keeps the promise).
 */
export function safeJson(value: unknown, space?: number): string {
  try {
    return JSON.stringify(sanitizeForJson(value), null, space);
  } catch {
    return JSON.stringify(null);
  }
}

/** The engine-preview slice QuickTabPricing feeds to the AUTO price writer. */
export interface PricingPreviewLike {
  listToman: number | null;
  specialToman?: number | null;
}

/** Result of the AUTO-mode price write into the parent form (primitive strings only). */
/** AUTO-mode price write into the parent form. */
export interface AutoPriceWrites {
  price_toman: string;
  /** present when the special sale is active AND the engine produced a special price */
  sale_price_toman?: string;
}

/**
 * G61-S4c-B2e-8h — AUTO mode: the engine's preview output must ALSO be written
 * into the parent form's price fields, otherwise submit validation fails with
 * «لطفاً قیمت محصول را وارد کنید» although the summary already shows a list
 * price. Returns:
 *   • manual → null (current behavior untouched: the user owns the price)
 *   • auto + missing purchase cost → { price_toman: '' } (guard: never push a
 *     price derived from nothing; the cost field shows «قیمت خرید را وارد کنید»)
 *   • auto + cost → { price_toman: '<listToman>' } and, when the special sale is
 *     active and the engine produced one, sale_price_toman = '<specialToman>'.
 */
export function autoPriceWrites(
  mode: 'auto' | 'manual',
  saleEnabled: boolean,
  costOk: boolean,
  preview: PricingPreviewLike
): AutoPriceWrites | null {
  if (mode !== 'auto') return null;
  if (!costOk) return { price_toman: '' };
  const list = preview.listToman;
  if (list == null || !Number.isFinite(list)) return { price_toman: '' };
  const writes: AutoPriceWrites = { price_toman: String(list) };
  const special = preview.specialToman;
  if (saleEnabled && special != null && Number.isFinite(special)) writes.sale_price_toman = String(special);
  return writes;
}

/** G61-S4c-B2e-8i — hard cap for the quick gallery (same as the old field). */
export const QUICK_GALLERY_MAX_IMAGES = 10;

export interface QuickGalleryAddResult {
  /** Sanitized, deduplicated, capped list (only primitive strings). */
  urls: string[];
  /** True when at least one incoming url was already present (⇒ toast). */
  duplicate: boolean;
  /** Number of incoming items dropped because the 10-cap was reached. */
  skipped: number;
}

/**
 * G61-S4c-B2e-8i — pure add-into-gallery helper (format/limit logic shared by
 * QuickGallery and the unit tests): every entry passes sanitizeForJson (DOM
 * nodes/Events can never enter the form values), URLs already in the list are
 * never re-added, and the result never exceeds the 10-image cap.
 */
export function quickGalleryAdd(list: unknown[], incoming: unknown[]): QuickGalleryAddResult {
  const base: string[] = (Array.isArray(list) ? list : [])
    .map((u) => String(sanitizeForJson(u) ?? ''))
    .filter((u) => u.trim() !== '');
  const fresh: string[] = [];
  let duplicate = false;
  for (const raw of incoming) {
    const s = String(sanitizeForJson(raw) ?? '').trim();
    if (s === '') continue;
    if (base.includes(s) || fresh.includes(s)) {
      duplicate = true;
      continue;
    }
    fresh.push(s);
  }
  const room = QUICK_GALLERY_MAX_IMAGES - base.length;
  const accepted = fresh.slice(0, Math.max(0, room));
  const urls = [...base, ...accepted];
  return { urls, duplicate, skipped: Math.max(0, fresh.length - accepted.length) };
}

export interface QuickDraft {
  title: string;
  brand_id: string | null;
  brand_name: string | null;
  brand_logo_url: string | null;
  category_ids: string[];
  status: 'draft' | 'published';
  price_toman: string;
  discount_toman: string;
  inventory_quantity: string;
  sku: string;
  thumbnail: string;
  images: string[];
  short_description: string;
  description: string;
  key_features: { label: string; value: string }[];
  pros: string[];
  cons: string[];
  warranty_text: string;
  highlights: { icon: string; label: string }[];
  specifications: { group: string; specs: { label: string; value: string }[] }[];
  faq: { question: string; answer: string }[];
}

export const emptyQuickDraft = (): QuickDraft => ({
  title: '',
  brand_id: null,
  brand_name: null,
  brand_logo_url: null,
  category_ids: [],
  status: 'draft',
  price_toman: '',
  discount_toman: '',
  inventory_quantity: '',
  sku: '',
  thumbnail: '',
  images: [],
  short_description: '',
  description: '',
  key_features: [],
  pros: [],
  cons: [],
  warranty_text: '',
  highlights: [],
  specifications: [],
  faq: [],
});

export interface QuickErrors {
  title?: string;
  category_ids?: string;
  price_toman?: string;
  inventory_quantity?: string;
}

/** Required-field validation for a simple quick product (Persian messages). */
export function validateQuickDraft(d: QuickDraft): QuickErrors {
  const errors: QuickErrors = {};
  if (!d.title.trim()) errors.title = 'عنوان محصول الزامی است.';
  if (!d.category_ids.length) errors.category_ids = 'حداقل یک دسته‌بندی انتخاب کنید.';
  if (parseAmountToman(d.price_toman) <= 0) errors.price_toman = 'قیمت را وارد کنید.';
  if (d.inventory_quantity.trim() !== '' && toLatinDigits(d.inventory_quantity).replace(/\D/g, '') === '') {
    errors.inventory_quantity = 'موجودی باید عدد باشد.';
  }
  return errors;
}

export const isQuickDraftValid = (d: QuickDraft): boolean => Object.keys(validateQuickDraft(d)).length === 0;
/** The `values` object the shared payload builder expects. */
function draftToValues(d: QuickDraft, slugify: (t: string) => string): Record<string, unknown> {
  return {
    title: d.title.trim(),
    handle: slugify(d.title.trim()) || undefined,
    status: d.status,
    description: d.description.trim(),
    thumbnail: d.thumbnail || undefined,
    images: d.images,
    brand: d.brand_id || undefined,
    brand_name: d.brand_name || undefined,
    brand_logo_url: d.brand_logo_url || undefined,
    category_ids: d.category_ids,
    price_toman: String(parseAmountToman(d.price_toman)),
    sku: d.sku.trim(),
    manage_inventory: true,
    allow_backorder: false,
    inventory_quantity: d.inventory_quantity,
    short_description: d.short_description,
    key_features: d.key_features,
    pros: d.pros,
    cons: d.cons,
    warranty_text: d.warranty_text,
    highlights: d.highlights,
    specifications: d.specifications,
    faq: d.faq,
  };
}

/** metadata keys the Quick modal can produce (subset of the full form's). */
export function buildQuickMetadata(d: QuickDraft): Record<string, unknown> {
  const m: Record<string, unknown> = {};
  if (d.brand_id) m.brand = d.brand_id;
  if (d.brand_name) m.brand_name = d.brand_name;
  if (d.brand_logo_url) m.brand_logo_url = d.brand_logo_url;
  if (d.short_description.trim()) m.short_description = d.short_description.trim();
  if (d.key_features.length) m.key_features = d.key_features;
  if (d.pros.length) m.pros = d.pros;
  if (d.cons.length) m.cons = d.cons;
  // G61-S4c-B2e-8j — same keys/shapes as the full form's NewProductPage metadata
  // build: highlights filter+icon default, specifications grouped, faq q/a.
  if (d.highlights.length) m.highlights = d.highlights
    .filter((h) => h.label.trim() !== '')
    .map((h) => ({ icon: h.icon || 'Layers', label: h.label.trim() }));
  if (d.specifications.length) m.specifications = d.specifications
    .filter((g) => g.group.trim() !== '')
    .map((g) => ({
      group: g.group.trim(),
      specs: (g.specs || [])
        .filter((s) => s.label.trim() !== '' && s.value.trim() !== '')
        .map((s) => ({ label: s.label.trim(), value: s.value.trim() })),
    }));
  if (d.faq.length) m.faq = d.faq
    .filter((f) => f.question.trim() !== '' && f.answer.trim() !== '')
    .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }));
  if (d.warranty_text.trim()) m.warranty_text = d.warranty_text.trim();
  return m;
}

/**
 * Full CREATE payload for a simple product — same shape as the full form builds
 * (`title, description, handle, thumbnail, status, images, metadata` + the
 * SHARED `buildSimpleProductPayload` options/variants + categories).
 */
export function buildQuickCreatePayload(d: QuickDraft, deps: QuickDeps): Record<string, any> {
  const values = draftToValues(d, deps.slugify);
  const { options, variants } = buildSimpleProductPayload(values, deps);
  const metadata = buildQuickMetadata(d);
  const payload: Record<string, any> = {
    title: values.title,
    description: d.description.trim(),
    handle: values.handle,
    thumbnail: (values.thumbnail as string) || undefined,
    status: d.status,
    images: (d.images || []).map((url) => ({ url })),
    metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
    options,
    variants,
  };
  if (d.category_ids.length) payload.categories = d.category_ids.map((id) => ({ id }));
  return payload;
}

/** True when focus sits in a field where a bare letter key must be typed, not a shortcut. */
export function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return (el as HTMLElement).isContentEditable === true;
}

export interface ShortcutContext {
  typing: boolean;
  modalOpen: boolean;
}
/** Should this keydown open the Quick modal? (Alt+N anywhere; bare N when idle.) */
export function shouldOpenQuickModal(
  e: { altKey: boolean; code: string; ctrlKey: boolean; metaKey: boolean },
  ctx: ShortcutContext
): boolean {
  if (e.ctrlKey || e.metaKey) return false;
  if (e.code !== 'KeyN') return false;
  // Never while a modal/drawer is open (typing in the Quick modal must not
  // reopen it, and Alt+N must not re-enter an already-open modal).
  if (ctx.modalOpen) return false;
  if (e.altKey) return true;
  return !ctx.typing;
}

/** e.code → quick tab index (0-based) for Alt+Digit1..5 / Alt+Numpad1..5. */
export const QUICK_TAB_CODE_TO_INDEX: Readonly<Record<string, number>> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
  Numpad4: 3,
  Numpad5: 4,
};

/** Current quick-modal tab count (a 5th tab is built later → Alt+5 clamps). */
export const QUICK_TAB_COUNT = 4;

/**
 * G61-S4c-B2e-1 — Alt+Digit1..5 / Alt+Numpad1..5 (e.code) → quick tab index
 * 0..4, clamped to the LAST EXISTING tab so a missing 5th tab can never
 * crash the modal. Pass `tabCount` when the caller knows its own tab list;
 * without it the modal's current QUICK_TAB_COUNT is assumed (Alt+5 = last
 * tab). Any other code → null.
 */
export function quickTabFromCode(code: string, tabCount?: number): number | null {
  const idx = QUICK_TAB_CODE_TO_INDEX[code];
  if (idx === undefined) return null;
  const max = tabCount ?? QUICK_TAB_COUNT;
  if (max <= 0) return null;
  return Math.min(idx, max - 1);
}

/** Alt+Arrow → tab order direction; RTL layout (Persian) has Left = next. */
export function quickArrowDir(code: string, rtl: boolean): 'next' | 'prev' | null {
  if (code === 'ArrowLeft') return rtl ? 'next' : 'prev';
  if (code === 'ArrowRight') return rtl ? 'prev' : 'next';
  return null;
}

/** Target tab for Alt+Arrow from `currentTab`; null at a boundary (no wrap). */
export function quickArrowTab(
  code: string,
  rtl: boolean,
  currentTab: number,
  tabCount: number
): number | null {
  const dir = quickArrowDir(code, rtl);
  if (dir === null || tabCount <= 0) return null;
  const target = dir === 'next' ? currentTab + 1 : currentTab - 1;
  return target >= 0 && target < tabCount ? target : null;
}

/** The event fields a capture-phase keydown listener must inspect. */
export interface QuickTabKeyEvent {
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * True for EVERY handled Alt+quick-tab combo (digits, numpad, arrows).
 * False when Ctrl/Meta is pressed (never hijack browser/desktop shortcuts)
 * or when Alt is not held. A listener that sees `true` must call
 * preventDefault() + stopPropagation().
 */
export function isQuickTabKey(e: QuickTabKeyEvent): boolean {
  if (e.ctrlKey || e.metaKey) return false;
  if (!e.altKey) return false;
  return (
    QUICK_TAB_CODE_TO_INDEX[e.code] !== undefined ||
    e.code === 'ArrowLeft' ||
    e.code === 'ArrowRight'
  );
}

export interface TabBoundaryTarget {
  nextTab: number;
  focus: 'first' | 'last';
}
/**
 * Tab / Shift+Tab at the first or last focusable field of a tab panel:
 * hop to the neighbouring tab and focus its first (Tab) or last (Shift+Tab)
 * field. Returns null when the browser's natural Tab order should be kept.
 */
export function tabBoundaryTarget(
  tabCount: number,
  currentTab: number,
  atLast: boolean,
  atFirst: boolean,
  shift: boolean
): TabBoundaryTarget | null {
  if (!shift && atLast && currentTab < tabCount - 1) return { nextTab: currentTab + 1, focus: 'first' };
  if (shift && atFirst && currentTab > 0) return { nextTab: currentTab - 1, focus: 'last' };
  return null;
}

/** Plain Enter inside a single-line field → index of the next field, else null. */
export function nextIndexOnEnter(length: number, index: number): number | null {
  const n = index + 1;
  return n >= 0 && n < length ? n : null;
}