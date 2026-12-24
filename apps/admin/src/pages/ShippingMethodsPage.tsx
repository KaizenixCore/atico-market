import React, { useEffect, useState, useCallback } from 'react';
import {
  Truck,
  Plus,
  Pencil,
  Trash2,
  Search,
  AlertCircle,
  CheckCircle2,
  X,
  Save,
  Globe,
  Package,
  MapPin,
  ToggleLeft,
  DollarSign,
  ShoppingBag,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { adminApiFetch } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';

interface ShippingOption {
  id: string;
  name: string;
  price_type: 'flat' | 'calculated';
  provider_id: string;
  service_zone_id: string;
  shipping_profile_id: string;
  rules: Array<{ id: string; attribute: string; operator: string; value: string }>;
  type?: { id: string; label: string; description: string; code: string };
  prices?: Array<{ id: string; currency_code: string; amount: number; region_id?: string }>;
  service_zone?: { id: string; name: string };
  shipping_profile?: { id: string; name: string; type: string };
  provider?: { id: string; is_enabled: boolean };
  metadata?: Record<string, any>;
}

interface ShippingProfile {
  id: string;
  name: string;
  type: string;
}

const iranProvinces = [
  'آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'اصفهان', 'البرز', 'ایلام',
  'بوشهر', 'تهران', 'چهارمحال و بختیاری', 'خراسان جنوبی', 'خراسان رضوی',
  'خراسان شمالی', 'خوزستان', 'زنجان', 'سمنان', 'سیستان و بلوچستان', 'فارس',
  'قزوین', 'قم', 'کردستان', 'کرمان', 'کرمانشاه', 'کهگیلویه و بویراحمد',
  'گلستان', 'گیلان', 'لرستان', 'مازندران', 'مرکزی', 'هرمزگان', 'همدان', 'یزد',
];

interface OptionFormData {
  name: string;
  price_type: 'flat' | 'calculated';
  provider_id: string;
  shipping_profile_id: string;
  type_label: string;
  type_description: string;
  type_code: string;
  price_amount: number;
  price_currency: string;
  // Advanced metadata
  apply_mode: 'all' | 'provinces' | 'categories' | 'amount_threshold';
  applicable_provinces: string[];
  applicable_category_ids: string[];
  min_cart_amount: number;
  is_free_above_amount: boolean;
  is_active: boolean;
}

const defaultForm: OptionFormData = {
  name: '',
  price_type: 'flat',
  provider_id: 'manual_manual',
  shipping_profile_id: '',
  type_label: '',
  type_description: '',
  type_code: 'standard',
  price_amount: 0,
  price_currency: 'irr',
  apply_mode: 'all',
  applicable_provinces: [],
  applicable_category_ids: [],
  min_cart_amount: 0,
  is_free_above_amount: false,
  is_active: true,
};

function formatPriceDisplay(amount: number, currency: string): string {
  if (currency === 'irr') {
    const toman = Math.floor(amount / 10);
    return new Intl.NumberFormat('fa-IR').format(toman) + ' تومان';
  }
  return `${amount} ${currency.toUpperCase()}`;
}

function OptionFormModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  profiles,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: OptionFormData) => Promise<void>;
  initialData?: ShippingOption | null;
  profiles: ShippingProfile[];
}) {
  const [form, setForm] = useState<OptionFormData>(defaultForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialData) {
      const meta = initialData.metadata || {};
      setForm({
        name: initialData.name || '',
        price_type: initialData.price_type || 'flat',
        provider_id: initialData.provider_id || 'manual_manual',
        shipping_profile_id: initialData.shipping_profile_id || '',
        type_label: initialData.type?.label || '',
        type_description: initialData.type?.description || '',
        type_code: initialData.type?.code || 'standard',
        price_amount: initialData.prices?.[0]?.amount || 0,
        price_currency: initialData.prices?.[0]?.currency_code || 'irr',
        apply_mode: meta.applicable_provinces?.length ? 'provinces' : meta.applicable_category_ids?.length ? 'categories' : meta.min_cart_amount ? 'amount_threshold' : 'all',
        applicable_provinces: meta.applicable_provinces || [],
        applicable_category_ids: meta.applicable_category_ids || [],
        min_cart_amount: meta.min_cart_amount || 0,
        is_free_above_amount: meta.is_free_above_amount || false,
        is_active: meta.is_active !== false,
      });
    } else {
      setForm({ ...defaultForm, shipping_profile_id: profiles[0]?.id || '' });
    }
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('نام روش ارسال الزامی است'); return; }
    // G62-SHIP-1: حالت «استان‌های خاص» بدون انتخاب هیچ استانی نباید ذخیره شود
    // (قبلاً آرایهٔ خالی ذخیره می‌شد و جدول/استور آن را «همه استان‌ها» می‌دیدند).
    if (form.apply_mode === 'provinces' && form.applicable_provinces.length === 0) {
      setError('حداقل یک استان انتخاب کنید');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(form);
      onClose();
    } catch (err: any) {
      setError(err.message || 'خطا در ذخیره');
    } finally {
      setSaving(false);
    }
  };

  const toggleProvince = (province: string) => {
    setForm((f) => ({
      ...f,
      applicable_provinces: f.applicable_provinces.includes(province)
        ? f.applicable_provinces.filter((p) => p !== province)
        : [...f.applicable_provinces, province],
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto" dir="rtl">
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-900">
            {initialData ? 'ویرایش روش ارسال' : 'افزودن روش ارسال جدید'}
          </h3>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100 text-slate-400 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
            </div>
          )}

          {/* Basic Fields */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">نام روش ارسال</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              placeholder="مثال: ارسال عادی" required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">نوع قیمت</label>
              <select value={form.price_type} onChange={(e) => setForm({ ...form, price_type: e.target.value as 'flat' | 'calculated' })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white">
                <option value="flat">ثابت (Flat)</option>
                <option value="calculated">محاسبه‌ای</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">هزینه (ریال)</label>
              <input type="number" value={form.price_amount} onChange={(e) => setForm({ ...form, price_amount: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                placeholder="۱۵۰۰۰۰" min={0} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">پروفایل ارسال</label>
              <select value={form.shipping_profile_id} onChange={(e) => setForm({ ...form, shipping_profile_id: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white">
                {profiles.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">کد نوع</label>
              <input type="text" value={form.type_code} onChange={(e) => setForm({ ...form, type_code: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                placeholder="standard" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">برچسب نوع</label>
            <input type="text" value={form.type_label} onChange={(e) => setForm({ ...form, type_label: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              placeholder="عادی" />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">توضیحات</label>
            <textarea value={form.type_description} onChange={(e) => setForm({ ...form, type_description: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              placeholder="ارسال ۳ تا ۵ روز کاری" rows={2} />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">ارز</label>
            <select value={form.price_currency} onChange={(e) => setForm({ ...form, price_currency: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white">
              <option value="irr">IRR - ریال ایران</option>
              <option value="eur">EUR - یورو</option>
              <option value="usd">USD - دلار</option>
            </select>
          </div>

          {/* ═══ Advanced Settings ═══ */}
          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center gap-2 mb-4">
              <Package className="w-4 h-4 text-indigo-500" />
              <h4 className="text-sm font-bold text-slate-800">تنظیمات پیشرفته</h4>
            </div>

            {/* Status toggle */}
            <div className="flex items-center justify-between mb-4 p-3 bg-slate-50 rounded-xl">
              <div className="flex items-center gap-2">
                <ToggleLeft className="w-4 h-4 text-slate-500" />
                <span className="text-sm font-medium text-slate-700">وضعیت</span>
              </div>
              <button type="button" onClick={() => setForm({ ...form, is_active: !form.is_active })}
                className={cn("relative w-12 h-6 rounded-full transition-colors", form.is_active ? "bg-emerald-500" : "bg-gray-300")}>
                <span className={cn("absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all", form.is_active ? "left-0.5" : "right-0.5")} />
              </button>
            </div>

            {/* Apply mode */}
            <div className="space-y-1.5 mb-4">
              <label className="text-sm font-medium text-slate-700">محدوده اعمال</label>
              <select value={form.apply_mode} onChange={(e) => setForm({ ...form, apply_mode: e.target.value as any })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white">
                <option value="all">همه استان‌ها</option>
                <option value="provinces">استان‌های خاص</option>
                <option value="amount_threshold">حداقل مبلغ سبد خرید</option>
              </select>
            </div>

            {/* Province selector */}
            {form.apply_mode === 'provinces' && (
              <div className="space-y-1.5 mb-4">
                <label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  استان‌های مجاز
                </label>
                <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-2 border border-slate-200 rounded-xl">
                  {iranProvinces.map((p) => (
                    <button key={p} type="button" onClick={() => toggleProvince(p)}
                      className={cn("text-xs px-2 py-1.5 rounded-lg border transition-colors",
                        form.applicable_provinces.includes(p)
                          ? "bg-indigo-50 border-indigo-300 text-indigo-700"
                          : "border-slate-200 text-slate-500 hover:border-slate-300")}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Amount threshold */}
            {form.apply_mode === 'amount_threshold' && (
              <>
                <div className="space-y-1.5 mb-3">
                  <label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                    حداقل مبلغ سبد خرید (ریال)
                  </label>
                  <input type="number" value={form.min_cart_amount} onChange={(e) => setForm({ ...form, min_cart_amount: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                    placeholder="۵۰۰۰۰۰" min={0} />
                </div>
                <label className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl cursor-pointer">
                  <input type="checkbox" checked={form.is_free_above_amount} onChange={(e) => setForm({ ...form, is_free_above_amount: e.target.checked })}
                    className="accent-indigo-500 w-4 h-4" />
                  <span className="text-sm text-slate-700">بالای این مبلغ رایگان شود</span>
                </label>
              </>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button type="submit" disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50">
              {saving ? (<><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />در حال ذخیره...</>) : (<><Save className="w-4 h-4" />{initialData ? 'ویرایش' : 'ایجاد روش ارسال'}</>)}
            </button>
            <button type="button" onClick={onClose} className="px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">انصراف</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ShippingMethodsPage() {
  const [options, setOptions] = useState<ShippingOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingOption, setEditingOption] = useState<ShippingOption | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ShippingProfile[]>([]);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotif = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [optionsData, profilesData] = await Promise.all([
        adminApiFetch<{ shipping_options: ShippingOption[] }>('/admin/shipping-options', {
          params: {
            limit: 100,
            fields:
              'id,name,price_type,provider_id,service_zone_id,shipping_profile_id,' +
              'type.id,type.label,type.description,type.code,' +
              'prices.id,prices.currency_code,prices.amount,' +
              'service_zone.id,service_zone.name,' +
              'shipping_profile.id,shipping_profile.name,shipping_profile.type,' +
              'provider.id,provider.is_enabled,metadata',
          },
        }),
        adminApiFetch<{ shipping_profiles: ShippingProfile[] }>('/admin/shipping-profiles', { params: { limit: 100 } }),
      ]);
      setOptions(optionsData.shipping_options || []);
      setProfiles(profilesData.shipping_profiles || []);
    } catch (err: any) {
      showNotif('error', err.message || 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleDelete = async (id: string) => {
    if (!confirm('آیا از حذف این روش ارسال اطمینان دارید؟')) return;
    setDeleting(id);
    try {
      await adminApiFetch(`/admin/shipping-options/${id}`, { method: 'DELETE' });
      setOptions((prev) => prev.filter((o) => o.id !== id));
      showNotif('success', 'روش ارسال با موفقیت حذف شد');
    } catch (err: any) {
      showNotif('error', err.message || 'خطا در حذف');
    } finally {
      setDeleting(null);
    }
  };

  const handleSave = async (formData: OptionFormData) => {
    const metadata: Record<string, any> = {
      applicable_provinces: formData.apply_mode === 'provinces' ? formData.applicable_provinces : [],
      applicable_category_ids: formData.apply_mode === 'categories' ? formData.applicable_category_ids : [],
      min_cart_amount: formData.apply_mode === 'amount_threshold' ? formData.min_cart_amount : 0,
      is_free_above_amount: formData.apply_mode === 'amount_threshold' ? formData.is_free_above_amount : false,
      is_active: formData.is_active,
    };

    // G62-SHIP-1: rule «enabled_in_store» با وضعیت همگام می‌شود. فیلتر بومی هسته
    // (listShippingOptionsForContext) فقط ruleها + آدرس را می‌بیند، پس بدون این
    // همگام‌سازی روش غیرفعال همچنان در استوک/افزودن به سبد ظاهر می‌شد.
    const enabledRules = [
      { attribute: 'enabled_in_store', value: formData.is_active ? 'true' : 'false', operator: 'eq' },
      { attribute: 'is_return', value: 'false', operator: 'eq' },
    ];

    if (editingOption) {
      const payload: Record<string, any> = {
        name: formData.name,
        price_type: formData.price_type,
        provider_id: formData.provider_id,
        shipping_profile_id: formData.shipping_profile_id,
        type: { label: formData.type_label || formData.name, description: formData.type_description, code: formData.type_code },
        prices: [{ currency_code: formData.price_currency, amount: formData.price_type === 'flat' ? formData.price_amount : 0 }],
        metadata,
        rules: enabledRules,
      };
      await adminApiFetch(`/admin/shipping-options/${editingOption.id}`, { method: 'POST', body: JSON.stringify(payload) });
      showNotif('success', 'روش ارسال با موفقیت ویرایش شد');
    } else {
      const zoneRes = await adminApiFetch<{ success: boolean; service_zone_id: string }>('/admin/custom/shipping-setup/ensure-zone', { method: 'POST' });
      if (!zoneRes?.service_zone_id) throw new Error('منطقه تحویل ایران یافت نشد.');
      const payload: Record<string, any> = {
        name: formData.name,
        price_type: formData.price_type,
        provider_id: formData.provider_id,
        service_zone_id: zoneRes.service_zone_id,
        shipping_profile_id: formData.shipping_profile_id,
        type: { label: formData.type_label || formData.name, description: formData.type_description, code: formData.type_code },
        prices: [{ currency_code: formData.price_currency, amount: formData.price_type === 'flat' ? formData.price_amount : 0 }],
        metadata,
        rules: enabledRules,
      };
      await adminApiFetch('/admin/shipping-options', { method: 'POST', body: JSON.stringify(payload) });
      showNotif('success', 'روش ارسال جدید با موفقیت ایجاد شد');
    }
    await loadData();
  };

  const filteredOptions = searchQuery
    ? options.filter((o) => o.name.toLowerCase().includes(searchQuery.toLowerCase()) || o.type?.label?.toLowerCase().includes(searchQuery.toLowerCase()))
    : options;

  return (
    <div className="space-y-6" dir="rtl">
      <PageHeader title="روش‌های ارسال" subtitle="مدیریت روش‌های ارسال، هزینه‌ها، مناطق و تنظیمات پیشرفته">
        <button onClick={() => { setEditingOption(null); setShowModal(true); }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm">
          <Plus className="w-4 h-4" />افزودن روش ارسال
        </button>
      </PageHeader>

      {notification && (
        <div className={cn('flex items-center gap-2 p-4 rounded-xl border text-sm',
          notification.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800')}>
          {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          {notification.message}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی روش ارسال..."
            className="w-full pr-10 pl-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white" />
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded-xl">
          <Package className="w-3.5 h-3.5" />{toPersianDigits(filteredOptions.length)} روش ارسال
        </div>
      </div>

      <div className="bg-white rounded-2xl card-shadow overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (<div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse" />))}
          </div>
        ) : filteredOptions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mb-4">
              <Truck className="w-8 h-8 text-slate-400" />
            </div>
            <p className="text-sm font-medium text-slate-600 mb-1">{searchQuery ? 'نتیجه‌ای یافت نشد' : 'هنوز روش ارسالی تعریف نشده'}</p>
            <p className="text-xs text-slate-400 max-w-xs">{searchQuery ? 'با عبارتی دیگر جستجو کنید' : 'اولین روش ارسال را اضافه کنید'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-right px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wider">نام روش</th>
                  <th className="text-right px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wider">نوع</th>
                  <th className="text-right px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wider">هزینه</th>
                  <th className="text-right px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wider">محدوده</th>
                  <th className="text-right px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wider">وضعیت</th>
                  <th className="text-right px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wider">منطقه</th>
                  <th className="text-left px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wider">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredOptions.map((option) => {
                  const meta = option.metadata || {};
                  const isActive = meta.is_active !== false;
                  const scope = meta.applicable_provinces?.length
                    ? `${meta.applicable_provinces.length} استان`
                    : meta.min_cart_amount
                    ? `از ${formatPriceDisplay(meta.min_cart_amount, 'irr')}`
                    : 'همه استان‌ها';
                  return (
                    <tr key={option.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-indigo-50 rounded-xl flex items-center justify-center flex-shrink-0">
                            <Truck className="w-4.5 h-4.5 text-indigo-600" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-800">{option.name}</p>
                            {option.type?.label && <p className="text-xs text-slate-400 mt-0.5">{option.type.label}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className={cn('text-xs px-2 py-1 rounded-lg font-medium',
                          option.price_type === 'flat' ? 'bg-blue-50 text-blue-700' : 'bg-purple-50 text-purple-700')}>
                          {option.price_type === 'flat' ? 'ثابت' : 'محاسبه‌ای'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-sm font-medium text-slate-800" dir="ltr">
                          {option.prices?.[0] ? formatPriceDisplay(option.prices[0].amount, option.prices[0].currency_code) : '-'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-xs text-slate-500">{scope}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={cn('text-xs px-2 py-1 rounded-lg font-medium', isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                          {isActive ? 'فعال' : 'غیرفعال'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-sm text-slate-600">{option.service_zone?.name || '-'}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-left">
                        <div className="flex items-center gap-2">
                          <button onClick={() => { setEditingOption(option); setShowModal(true); }}
                            className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="ویرایش">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDelete(option.id)} disabled={deleting === option.id}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50" title="حذف">
                            {deleting === option.id ? <div className="w-4 h-4 border-2 border-rose-300 border-t-rose-600 rounded-full animate-spin" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-amber-50 border border-amber-100 rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-800 mb-1">نکته</p>
            <p className="text-xs text-amber-700 leading-relaxed">
              تنظیمات پیشرفته (استان‌های مجاز، حداقل مبلغ، رایگان‌سازی) در metadata هر روش ارسال ذخیره می‌شوند
              و در فروشگاه به صورت خودکار اعمال می‌گردند.
            </p>
          </div>
        </div>
      </div>

      <OptionFormModal isOpen={showModal} onClose={() => { setShowModal(false); setEditingOption(null); }}
        onSave={handleSave} initialData={editingOption} profiles={profiles} />
    </div>
  );
}