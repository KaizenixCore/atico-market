import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShoppingBag,
  Save,
  RefreshCw,
  ChevronRight,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { ToastViewport, useToast } from '@/components/ui/Toast';
import { BulkModal } from '@/components/products/bulk/bulk-modal';
import { cn } from '@/lib/utils';
import { formatNumber, toPersianDigits } from '@/lib/format';
import {
  torobApi,
  type TorobConfig,
  type TorobPreviewResponse,
  type TorobPriceUnit,
  type TorobWarningType,
} from '@/lib/torob-api';

const WARNING_LABELS: Record<TorobWarningType, string> = {
  no_image: 'بدون تصویر',
  no_price: 'بدون قیمت',
  out_of_stock: 'ناموجود',
};

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition-shadow disabled:bg-slate-50 disabled:text-slate-400';

function TextField({
  label,
  hint,
  value,
  onChange,
  placeholder,
  dir = 'ltr',
  disabled,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  dir?: 'ltr' | 'rtl';
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-slate-700">{label}</label>
      <input
        dir={dir}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={INPUT_CLASS}
      />
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function SettingsCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-6 space-y-4">
      <div className="h-5 w-32 rounded-full bg-slate-100 animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-4 w-24 rounded-full bg-slate-100 animate-pulse" />
            <div className="h-11 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TorobPage({ onBack }: { onBack?: () => void }) {
  const { pushToast, toasts } = useToast();

  const [config, setConfig] = useState<TorobConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // مودال تأیید تغییر واحد قیمت (تغییر، قیمت‌های ترب را ۱۰ برابر جابه‌جا می‌کند)
  const [confirmOpen, setConfirmOpen] = useState(false);

  // ── فرم تنظیمات ──
  const [priceUnit, setPriceUnit] = useState<TorobPriceUnit>('rial');
  const [apiHostname, setApiHostname] = useState('');
  const [storefrontUrl, setStorefrontUrl] = useState('');
  const [productPathPrefix, setProductPathPrefix] = useState('');
  const [sellerName, setSellerName] = useState('');
  const [sellerCity, setSellerCity] = useState('');

  // ── پیش‌نمایش فید ──
  const [preview, setPreview] = useState<TorobPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await torobApi.getSettings();
      setConfig(res.config);
    } catch (err: any) {
      pushToast(err?.message || 'خطا در دریافت تنظیمات ترب', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const loadPreview = useCallback(async () => {
    setPreviewLoading(true);
    try {
      setPreview(await torobApi.preview(5));
    } catch (err: any) {
      pushToast(err?.message || 'خطا در دریافت پیش‌نمایش فید', 'error');
    } finally {
      setPreviewLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadSettings();
    loadPreview();
  }, [loadSettings, loadPreview]);

  // همگام‌سازی فرم با کانفیگ دریافتی از سرور
  useEffect(() => {
    if (!config) return;
    setPriceUnit(config.price_unit);
    setApiHostname(config.api_hostname);
    setStorefrontUrl(config.storefront_url);
    setProductPathPrefix(config.product_path_prefix);
    setSellerName(config.seller_name || '');
    setSellerCity(config.seller_city || '');
  }, [config]);

  // مثال زندهٔ تبدیل واحد — از قیمت اولین محصول پیش‌نمایش محاسبه می‌شود.
  // current_price فید همیشه تومان خالص است؛ مقدار دیتابیس بر اساس price_unit ساخته می‌شود.
  const priceExample = useMemo(() => {
    const first = preview?.products?.[0];
    if (!first || !(first.current_price > 0)) return null;
    const dbAmount = priceUnit === 'rial' ? first.current_price * 10 : first.current_price;
    const dbLabel = priceUnit === 'rial' ? 'ریال' : 'تومان';
    return `مثال: ${formatNumber(dbAmount)} ${dbLabel} در دیتابیس ← ${formatNumber(
      first.current_price
    )} تومان در ترب`;
  }, [preview, priceUnit]);

  const doSave = useCallback(
    async () => {
      setSaving(true);
      try {
        const res = await torobApi.saveSettings({
          price_unit: priceUnit,
          api_hostname: apiHostname.trim(),
          storefront_url: storefrontUrl.trim(),
          product_path_prefix: productPathPrefix.trim(),
          seller_name: sellerName.trim() || null,
          seller_city: sellerCity.trim() || null,
        });
        setConfig(res.config);
        setConfirmOpen(false);
        pushToast('تنظیمات ترب با موفقیت ذخیره شد', 'success');
        // تنظیمات فید تغییر کرد → پیش‌نمایش را خودکار رفرش کن
        loadPreview();
      } catch (err: any) {
        pushToast(err?.message || 'خطا در ذخیره تنظیمات', 'error');
      } finally {
        setSaving(false);
      }
    },
    [
      priceUnit,
      apiHostname,
      storefrontUrl,
      productPathPrefix,
      sellerName,
      sellerCity,
      pushToast,
      loadPreview,
    ]
  );

  const handleSave = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      // اگر واحد قیمت نسبت به مقدار ذخیره‌شده تغییر کرد، قبل از ذخیره تأیید بگیر
      if (config && priceUnit !== config.price_unit) {
        setConfirmOpen(true);
        return;
      }
      await doSave();
    },
    [config, priceUnit, doSave]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="ترب"
        subtitle="همگام‌سازی قیمت و موجودی کالاها با ترب — تنظیمات فید و پیش‌نمایش خروجی"
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
            بازگشت به ماژول‌ها
          </button>
        )}
      </PageHeader>

      {/* ─── بخش ۱: تنظیمات فید ─── */}
      {loading ? (
        <SettingsCardSkeleton />
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl card-shadow border border-slate-100 p-6 space-y-5"
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-800">تنظیمات فید ترب</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">
                واحد ذخیرهٔ قیمت در دیتابیس (نه واحد نمایش سایت)
              </label>
              <select
                value={priceUnit}
                onChange={(e) => setPriceUnit(e.target.value as TorobPriceUnit)}
                className={INPUT_CLASS}
              >
                <option value="rial">ریال — خروجی ترب ÷۱۰ به تومان (پیشنهادی)</option>
                <option value="toman">تومان — بدون تبدیل</option>
              </select>
              {priceExample ? (
                <p className="text-xs text-slate-500">
                  <span className="font-medium text-slate-600">{priceExample}</span>
                </p>
              ) : (
                <p className="text-xs text-slate-400">
                  واحد نمایش قیمت‌های سایت مستقل از این تنظیم است.
                </p>
              )}
            </div>

            <TextField
              label="Hostname API فروشگاه"
              hint="هاستی که ترب باید Product API v3 را از آن بخواند."
              value={apiHostname}
              onChange={setApiHostname}
              placeholder="api.aticomarket.com"
            />

            <TextField
              label="آدرس فروشگاه"
              hint="برای ساخت page_url محصولات (باید مطلق باشد)."
              value={storefrontUrl}
              onChange={setStorefrontUrl}
              placeholder="https://aticomarket.com"
            />

            <TextField
              label="پیشوند مسیر محصول"
              hint="بعد از آدرس فروشگاه قرار می‌گیرد."
              value={productPathPrefix}
              onChange={setProductPathPrefix}
              placeholder="/ir/products/"
            />

            <TextField
              label="نام فروشنده"
              hint="اختیاری — در فید ارسال می‌شود."
              value={sellerName}
              onChange={setSellerName}
              placeholder="آتیکو مارکت"
              dir="rtl"
            />

            <TextField
              label="شهر فروشنده"
              hint="اختیاری — در فید ارسال می‌شود."
              value={sellerCity}
              onChange={setSellerCity}
              placeholder="تهران"
              dir="rtl"
            />
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-60"
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات'}
            </button>
          </div>
        </form>
      )}

      {/* ─── بخش ۲: پیش‌نمایش محصولات ─── */}
      <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-800">پیش‌نمایش فید</h2>
            {preview && preview.total != null && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                {toPersianDigits(preview.products.length)} از {toPersianDigits(preview.total)} محصول
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={loadPreview}
            disabled={previewLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={cn('w-4 h-4', previewLoading && 'animate-spin')} />
            بروزرسانی
          </button>
        </div>

        {previewLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : preview && preview.products.length > 0 ? (
          <>
            <div className="overflow-x-auto -mx-2">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-right text-xs font-medium text-slate-400 border-b border-slate-100">
                    <th className="px-2 py-2 font-medium">محصول</th>
                    <th className="px-2 py-2 font-medium whitespace-nowrap">قیمت (تومان)</th>
                    <th className="px-2 py-2 font-medium whitespace-nowrap">موجودی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {preview.products.map((p) => (
                    <tr key={p.page_unique} className="hover:bg-slate-50/50">
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-700 line-clamp-1">
                            {p.title || '—'}
                          </span>
                          <a
                            href={p.page_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-shrink-0 text-slate-300 hover:text-indigo-600 transition-colors"
                            aria-label="مشاهدهٔ صفحهٔ محصول"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                        {p.category_name && (
                          <span className="text-xs text-slate-400">{p.category_name}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap font-medium text-slate-700">
                        {p.current_price > 0 ? formatNumber(p.current_price) : '—'}
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 text-xs font-medium',
                            p.availability ? 'text-emerald-600' : 'text-slate-400'
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              p.availability ? 'bg-emerald-500' : 'bg-slate-300'
                            )}
                          />
                          {p.availability ? 'موجود' : 'ناموجود'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-400">
              نمایش {toPersianDigits(preview.products.length)} محصول اول — این خروجی دقیقاً همان
              پاسخ Product API v3 ترب است.
            </p>
          </>
        ) : (
          <div className="rounded-xl bg-slate-50 p-6 text-center">
            <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-500">
              محصولی برای ارسال به ترب یافت نشد.
            </p>
          </div>
        )}

        {preview && preview.warnings.length > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-100 p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span className="text-sm font-bold">
                {toPersianDigits(preview.warnings.length)} هشدار در فید
              </span>
            </div>
            <ul className="space-y-1 text-xs text-amber-600">
              {preview.warnings.slice(0, 10).map((w, i) => (
                <li key={`${w.page_unique}-${w.type}-${i}`} className="flex items-center gap-2">
                  <span className="font-bold">{WARNING_LABELS[w.type] || w.type}</span>
                  <span className="text-amber-500/80" dir="ltr">
                    {w.page_unique}
                  </span>
                </li>
              ))}
              {preview.warnings.length > 10 && (
                <li className="text-amber-500/80">
                  و {toPersianDigits(preview.warnings.length - 10)} هشدار دیگر…
                </li>
              )}
            </ul>
          </div>
        )}
      </div>

      {confirmOpen && (
        <BulkModal
          title="تغییر واحد قیمت"
          subtitle="تأیید نهایی قبل از ذخیره"
          onClose={() => setConfirmOpen(false)}
          footer={
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={doSave}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors disabled:opacity-50"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                {saving ? 'در حال ذخیره…' : 'تأیید و ذخیره'}
              </button>
            </div>
          }
        >
          <div className="space-y-3 px-1 py-2">
            <div className="flex items-start gap-3 rounded-xl bg-amber-50 border border-amber-100 p-4">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm font-medium text-amber-700">
                با این تغییر، قیمت همهٔ محصولات در ترب ۱۰ برابر تغییر می‌کند. مطمئن هستید؟
              </p>
            </div>
            {priceExample && (
              <p className="text-xs text-slate-500">
                <span className="font-medium text-slate-600">{priceExample}</span>
              </p>
            )}
          </div>
        </BulkModal>
      )}

      <ToastViewport toasts={toasts} />
    </div>
  );
}
