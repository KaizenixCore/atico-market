import type { MedusaCategory } from '@/types/medusa';

/** نرمال‌سازی فارسی — برای جستجو در هر دو طرف مقایسه اعمال می‌شود */
export function normalizeFa(s: string): string {
  return s
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, '')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** آیا یک دسته ریشه است (والد ندارد) */
export function isRoot(c: MedusaCategory): boolean {
  return (
    c.parent_category_id === null ||
    c.parent_category_id === undefined ||
    c.parent_category_id === ''
  );
}

/** مرتب‌سازی بر اساس rank سپس نام فارسی */
export function byRankName(a: MedusaCategory, b: MedusaCategory): number {
  return (
    (a.rank ?? 0) - (b.rank ?? 0) ||
    (a.name ?? '').localeCompare(b.name ?? '', 'fa')
  );
}

/**
 * جمع‌آوری همه‌ی idهای نوادگان (به‌صورت بازگشتی) — برای Cycle Guard
 * و شمارش تعداد کل زیردسته‌ها
 */
export function collectDescendantIds(cat: MedusaCategory): Set<string> {
  const ids = new Set<string>();
  const walk = (c: MedusaCategory) => {
    for (const child of c.category_children ?? []) {
      if (ids.has(child.id)) continue;
      ids.add(child.id);
      walk(child);
    }
  };
  walk(cat);
  return ids;
}

/** تعداد فرزندان مستقیم */
export function countDirectChildren(cat: MedusaCategory): number {
  return cat.category_children?.length ?? 0;
}

/** تعداد کل نوادگان (بازگشتی) */
export function countAllDescendants(cat: MedusaCategory): number {
  return collectDescendantIds(cat).size;
}

/** تعداد محصولات متصل به خودِ دسته (نه فرزندان) — از فیلد مجازی یا ۰ */
export function countProducts(cat: MedusaCategory): number {
  return cat.products_count ?? 0;
}

/**
 * ساخت مسیر کامل یک دسته (مثلاً «لوازم خانگی بزرگ › یخچال و فریزر»)
 * از روی id والد + آرایه‌ی همه‌ی گره‌ها
 */
export function buildPathById(categories: MedusaCategory[]): Map<string, string> {
  const map = new Map<string, string>();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const findChain = (c: MedusaCategory, seen: Set<string>): string[] => {
    if (seen.has(c.id)) return [c.name];
    seen.add(c.id);
    if (c.parent_category_id && byId.has(c.parent_category_id)) {
      const parent = byId.get(c.parent_category_id)!;
      return [...findChain(parent, seen), c.name];
    }
    return [c.name];
  };
  for (const n of categories) {
    map.set(n.id, findChain(n, new Set()).join(' › '));
  }
  return map;
}

export type FlatCategoryNode = { category: MedusaCategory; depth: number };