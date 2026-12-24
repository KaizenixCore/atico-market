import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight, Edit, Package, Calendar, Hash,
  AlertCircle, ImageIcon, CheckCircle2,
  XCircle, Infinity as InfinityIcon, Save, X,
  Tag, Layers3, RefreshCw, ExternalLink, Eye,
  Copy, CheckCheck, Globe,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { ProductStatusBadge } from '@/components/products/ProductStatusBadge';
import { getProductById, adminApiFetch } from '@/lib/medusa-client';
import { formatDate, toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getProductUrl } from '@/lib/storefront';
import type { MedusaProduct, MedusaVariant } from '@/types/medusa';

const REGION_IRR_ID = 'reg_01KV6TW5B0TKP8AP2S7BHKBWYX';

function rialToToman(amount?: number): string {
  if (!amount || amount <= 0) return '';
  return Math.floor(amount / 10).toLocaleString('fa-IR');
}

function getIrrPrice(variant: MedusaVariant) {
  return (variant.prices || []).find(p => p.currency_code?.toLowerCase() === 'irr');
}

function InventoryBadge({ variant }: { variant: MedusaVariant }) {
  const manages = variant.manage_inventory === true;
  const qty = Number(variant.inventory_quantity || 0);
  if (!manages) return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
      <InfinityIcon className="w-3 h-3" />نامحدود
    </span>
  );
  if (qty <= 0) {
    if (variant.allow_backorder) return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
        پیش‌سفارش
      </span>
    );
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-100">
        <XCircle className="w-3 h-3" />ناموجود
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
      <CheckCircle2 className="w-3 h-3" />{toPersianDigits(qty)} عدد
    </span>
  );
}

function VariantEditRow({
  variant,
  productId,
  onSaved,
}: {
  variant: MedusaVariant;
  productId: string;
  onSaved: () => void;
}) {
  const irrPrice = getIrrPrice(variant);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [priceToman, setPriceToman] = useState(
    irrPrice ? String(Math.floor(irrPrice.amount / 10)) : ''
  );
  const [qty, setQty] = useState(String(variant.inventory_quantity || ''));

  const handleSave = async () => {
    setSaving(true);
    try {
      const rialAmount = priceToman ? Math.round(Number(priceToman) * 10) : 0;
      const updatePayload: Record<string, any> = {};

      // Only update prices if a price is entered
      if (rialAmount > 0) {
        updatePayload.prices = [{ currency_code: 'irr', amount: rialAmount, region_id: REGION_IRR_ID }];
      }

      // Only update inventory_quantity if a quantity is entered
      // If empty, preserve the existing quantity
      const qtyStr = qty.trim();
      if (qtyStr !== '') {
        const qtyNum = Number(qtyStr);
        if (!isNaN(qtyNum) && qtyNum >= 0) {
          updatePayload.inventory_quantity = qtyNum;
        }
      }

      // Only make the API call if there's something to update
      if (Object.keys(updatePayload).length === 0) {
        setEditing(false);
        return;
      }

      await adminApiFetch(`/admin/products/${productId}/variants/${variant.id}`, {
        method: 'POST',
        body: JSON.stringify(updatePayload),
      });
      setEditing(false);
      onSaved();
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const tomanPrice = irrPrice ? rialToToman(irrPrice.amount) : null;

  return (
    <div className={cn(
      'rounded-xl border transition-all',
      editing ? 'border-indigo-200 bg-indigo-50/30' : 'border-slate-100 bg-white hover:border-indigo-100 hover:bg-indigo-50/10'
    )}>
      <div className="flex items-center gap-3 p-3.5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-50 to-indigo-100 flex items-center justify-center flex-shrink-0">
          <Package className="w-4 h-4 text-indigo-500" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-800 truncate">
            {variant.title || 'واریانت پیش‌فرض'}
          </p>
          {variant.sku && (
            <p className="text-xs text-slate-400 font-mono mt-0.5" dir="ltr">
              SKU: {variant.sku}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {tomanPrice ? (
            <span className="text-sm font-bold text-slate-800 tabular-nums">
              {tomanPrice} تومان
            </span>
          ) : (
            <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              بدون قیمت
            </span>
          )}
          <InventoryBadge variant={variant} />
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className={cn(
              'p-1.5 rounded-lg transition-colors text-xs font-medium flex items-center gap-1',
              editing
                ? 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100'
            )}
          >
            {editing ? <X className="w-3.5 h-3.5" /> : <Edit className="w-3.5 h-3.5" />}
            {editing ? 'بستن' : 'ویرایش'}
          </button>
        </div>
      </div>

      {editing && (
        <div className="px-3.5 pb-3.5 pt-0 border-t border-indigo-100">
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                قیمت (تومان)
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={priceToman}
                  onChange={e => setPriceToman(e.target.value)}
                  placeholder="85000"
                  className="w-full px-3 py-2 pr-3 pl-14 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-left bg-white"
                  dir="ltr"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  تومان
                </span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                موجودی (عدد)
              </label>
              <input
                type="number"
                value={qty}
                onChange={e => setQty(e.target.value)}
                placeholder="50"
                min="0"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 text-left bg-white"
                dir="ltr"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {saving
                ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />ذخیره...</>
                : <><Save className="w-3.5 h-3.5" />ذخیره</>
              }
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-slate-500 text-xs font-medium hover:bg-slate-50 transition-colors"
            >
              <X className="w-3.5 h-3.5" />انصراف
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── کامپوننت آدرس فروشگاه ───
function StorefrontLinkCard({ handle }: { handle?: string | null }) {
  const [copied, setCopied] = useState(false);

  const productUrl = handle
    ? getProductUrl(handle)
    : null;

  const handleCopy = () => {
    if (!productUrl) return;
    navigator.clipboard.writeText(productUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="bg-white rounded-2xl p-5 card-shadow">
      {/* هدر */}
      <h3 className="text-sm font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
        <div className="w-6 h-6 rounded-lg bg-green-50 flex items-center justify-center">
          <Globe className="w-3.5 h-3.5 text-green-600" />
        </div>
        آدرس در فروشگاه
      </h3>

      {productUrl ? (
        <div className="space-y-3">

          {/* نمایش آدرس */}
          <div
            className="group flex items-center gap-2 bg-slate-50 hover:bg-green-50 border border-slate-200 hover:border-green-300 rounded-xl px-3 py-2.5 transition-all cursor-pointer"
            onClick={() => window.open(productUrl, '_blank')}
            title="کلیک کنید تا صفحه محصول در سایت باز شود"
          >
            <span className="text-green-500 flex-shrink-0 text-sm">🌐</span>
            <span
              className="text-xs font-mono text-slate-500 group-hover:text-green-700 truncate flex-1 transition-colors"
              dir="ltr"
            >
              {productUrl}
            </span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-300 group-hover:text-green-500 flex-shrink-0 transition-colors" />
          </div>

          {/* دکمه باز کردن سایت */}
          <a
            href={productUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-green-600 to-emerald-500 text-white text-sm font-semibold hover:from-green-700 hover:to-emerald-600 transition-all shadow-sm shadow-green-200 group"
          >
            <Eye className="w-4 h-4 group-hover:scale-110 transition-transform" />
            مشاهده صفحه محصول در سایت
          </a>

          {/* دکمه کپی آدرس */}
          <button
            type="button"
            onClick={handleCopy}
            className={cn(
              'w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all',
              copied
                ? 'bg-green-50 border-green-300 text-green-700'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50'
            )}
          >
            {copied ? (
              <>
                <CheckCheck className="w-4 h-4" />
                آدرس کپی شد!
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                کپی آدرس
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="text-center py-5 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center mx-auto">
            <Globe className="w-5 h-5 text-slate-300" />
          </div>
          <p className="text-xs text-slate-400 font-medium">
            این محصول handle ندارد
          </p>
          <p className="text-xs text-slate-300">
            برای نمایش در سایت باید handle تعریف شود
          </p>
        </div>
      )}
    </div>
  );
}

// ─── صفحه اصلی ───
export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [product, setProduct] = useState<MedusaProduct | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadProduct = useCallback(async () => {
    if (!id) {
      setErrorMessage('شناسه محصول در آدرس وجود ندارد.');
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      setErrorMessage(null);
      const data = await getProductById(id);
      setProduct(data);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'خطا در دریافت اطلاعات محصول.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct, refreshKey]);

  const totalInventory = useMemo(() => {
    return product?.variants?.reduce(
      (sum, v) => sum + Number(v.inventory_quantity || 0), 0
    ) || 0;
  }, [product]);

  const firstIrrPrice = useMemo(() => {
    for (const v of product?.variants || []) {
      const p = getIrrPrice(v);
      if (p) return p;
    }
    return null;
  }, [product]);

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <div className="w-10 h-10 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
          <span className="text-sm">در حال دریافت اطلاعات محصول...</span>
        </div>
      </div>
    );
  }

  if (errorMessage || !product) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Link to="/products" className="hover:text-slate-700">محصولات</Link>
          <ArrowRight className="w-3.5 h-3.5" />
          <span className="text-slate-800 font-medium">خطا</span>
        </div>
        <div className="bg-white rounded-2xl p-8 card-shadow text-center">
          <div className="w-16 h-16 bg-rose-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-rose-500" />
          </div>
          <h2 className="text-lg font-bold text-slate-800 mb-2">محصول یافت نشد</h2>
          <p className="text-sm text-slate-500 mb-5">{errorMessage || 'اطلاعات محصول قابل دریافت نیست.'}</p>
          <button type="button" onClick={() => navigate('/products')}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors">
            بازگشت به محصولات
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link to="/products" className="hover:text-slate-700 transition-colors">محصولات</Link>
        <ArrowRight className="w-3.5 h-3.5" />
        <span className="text-slate-800 font-medium truncate">{product.title}</span>
      </div>

      <PageHeader
        title={product.title || 'جزئیات محصول'}
        subtitle={`${product.variants && product.variants.length > 1 ? 'محصول متغیر' : 'محصول ساده'} — مشاهده و ویرایش سریع اطلاعات محصول در پنل مدیریت آتیکو مارکت`}
      >
        <div className="flex items-center gap-2">
          {product.handle ? (
            <a
              href={getProductUrl(product.handle)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-green-50 hover:text-green-700 hover:border-green-200 transition-all"
              title="مشاهده در سایت"
            >
              <Eye className="w-4 h-4" />
              <span className="hidden sm:inline">مشاهده در سایت</span>
            </a>
          ) : (
            <span className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-100 text-slate-300 text-sm cursor-not-allowed">
              <Eye className="w-4 h-4" />
              <span className="hidden sm:inline">مشاهده در سایت</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setRefreshKey(k => k + 1)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-slate-500 text-sm font-medium hover:bg-slate-50 transition-colors"
            title="بارگذاری مجدد"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <Link
            to={`/products/${product.id}/edit`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-200"
          >
            <Edit className="w-4 h-4" />
            ویرایش محصول
          </Link>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* ── ستون اصلی ── */}
        <div className="lg:col-span-2 space-y-5">

          {/* اطلاعات اصلی */}
          <div className="bg-white rounded-2xl p-6 card-shadow">
            <h3 className="text-sm font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-indigo-50 flex items-center justify-center">
                <Tag className="w-3.5 h-3.5 text-indigo-600" />
              </div>
              اطلاعات اصلی
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-xs text-slate-400">عنوان محصول</p>
                <p className="text-sm font-semibold text-slate-800">{product.title || '—'}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-slate-400">زیرعنوان</p>
                <p className="text-sm text-slate-700">{product.subtitle || '—'}</p>
              </div>
              {product.description && (
                <div className="sm:col-span-2 space-y-1">
                  <p className="text-xs text-slate-400">توضیحات</p>
                  <p className="text-sm text-slate-700 leading-7 whitespace-pre-wrap line-clamp-4">
                    {product.description}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* واریانت‌ها */}
          <div className="bg-white rounded-2xl p-6 card-shadow">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-indigo-50 flex items-center justify-center">
                  <Layers3 className="w-3.5 h-3.5 text-indigo-600" />
                </div>
                متغیرها و قیمت
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100 font-medium">
                  {toPersianDigits(product.variants?.length || 0)} واریانت
                </span>
                <Link
                  to={`/products/${product.id}/edit`}
                  className="text-xs text-slate-500 hover:text-indigo-600 flex items-center gap-1 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  مدیریت کامل
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              {product.variants && product.variants.length > 0 ? (
                product.variants.map(variant => (
                  <VariantEditRow
                    key={variant.id}
                    variant={variant}
                    productId={product.id}
                    onSaved={() => setRefreshKey(k => k + 1)}
                  />
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-10 rounded-2xl border-2 border-dashed border-slate-200">
                  <Package className="w-10 h-10 text-slate-300 mb-2" />
                  <p className="text-sm text-slate-500 font-medium">هنوز متغیری ثبت نشده</p>
                  <Link
                    to={`/products/${product.id}/edit`}
                    className="mt-3 text-xs text-indigo-600 hover:underline"
                  >
                    برو به ویرایش محصول
                  </Link>
                </div>
              )}
            </div>

            {product.variants && product.variants.length > 0 && (
              <p className="text-xs text-slate-400 mt-3 flex items-center gap-1.5">
                <Edit className="w-3 h-3" />
                روی «ویرایش» هر واریانت کلیک کنید تا قیمت و موجودی را تغییر دهید.
              </p>
            )}
          </div>
        </div>

        {/* ── ستون کناری ── */}
        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">

          {/* ✅ آدرس در فروشگاه — جدید */}
          <StorefrontLinkCard handle={product.handle} />

          {/* تصویر شاخص */}
          <div className="bg-white rounded-2xl p-5 card-shadow">
            <h3 className="text-sm font-semibold text-slate-800 mb-3 pb-3 border-b border-slate-100">
              تصویر شاخص
            </h3>
            <div className="aspect-video rounded-xl bg-slate-50 border border-slate-200 overflow-hidden flex items-center justify-center">
              {product.thumbnail ? (
                <img
                  src={product.thumbnail}
                  alt={product.title}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="text-center">
                  <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-1" />
                  <p className="text-xs text-slate-400">بدون تصویر</p>
                </div>
              )}
            </div>
            {product.images && product.images.length > 1 && (
              <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">
                {product.images.slice(0, 5).map((img, i) => (
                  <div key={i} className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 flex-shrink-0 bg-slate-50">
                    <img src={img.url} alt="" className="w-full h-full object-cover" loading="lazy" />
                  </div>
                ))}
                {product.images.length > 5 && (
                  <div className="w-12 h-12 rounded-lg border border-slate-200 flex-shrink-0 bg-slate-100 flex items-center justify-center">
                    <span className="text-xs text-slate-500 font-medium">+{product.images.length - 5}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* وضعیت محصول */}
          <div className="bg-white rounded-2xl p-5 card-shadow">
            <h3 className="text-sm font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100">
              وضعیت محصول
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">وضعیت</span>
                <ProductStatusBadge status={product.status} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">موجودی کل</span>
                <span className={cn(
                  'text-sm font-semibold tabular-nums',
                  totalInventory > 0 ? 'text-emerald-600' : 'text-rose-500'
                )}>
                  {toPersianDigits(totalInventory)} عدد
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">قیمت پایه</span>
                <span className="text-sm font-bold text-slate-800">
                  {firstIrrPrice
                    ? `${rialToToman(firstIrrPrice.amount)} تومان`
                    : <span className="text-slate-400 font-normal text-xs">ثبت نشده</span>
                  }
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">تعداد واریانت</span>
                <span className="text-sm font-medium text-slate-700">
                  {toPersianDigits(product.variants?.length || 0)} واریانت
                </span>
              </div>
            </div>
          </div>

          {/* شناسه‌ها */}
          <div className="bg-white rounded-2xl p-5 card-shadow">
            <h3 className="text-sm font-semibold text-slate-800 mb-4 pb-3 border-b border-slate-100">
              شناسه‌ها
            </h3>
            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <Hash className="w-4 h-4 text-slate-300 mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Handle / Slug</p>
                  <p className="text-xs font-mono text-slate-700 mt-0.5 break-all">{product.handle || '—'}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-slate-300 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-slate-400">تاریخ ایجاد</p>
                  <p className="text-xs text-slate-700 mt-0.5">{formatDate(product.created_at)}</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-400 mb-0.5">Product ID</p>
                <p className="text-[10px] font-mono text-slate-400 break-all bg-slate-50 rounded-lg px-2 py-1.5">{product.id}</p>
              </div>
            </div>
          </div>

          {/* دکمه‌های عمل */}
          <div className="bg-white rounded-2xl p-4 card-shadow space-y-2">
            <Link
              to={`/products/${product.id}/edit`}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-indigo-500 text-white text-sm font-semibold hover:from-indigo-700 hover:to-indigo-600 transition-all shadow-sm shadow-indigo-200"
            >
              <Edit className="w-4 h-4" />
              ویرایش کامل محصول
            </Link>
            <Link
              to="/products"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-500 text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
              بازگشت به محصولات
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}
