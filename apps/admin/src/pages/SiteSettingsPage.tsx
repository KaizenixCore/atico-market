import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Save,
  CheckCircle2,
  AlertCircle,
  Globe,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';
import { adminApiFetch } from '@/lib/medusa-client';
import { MediaField } from '@/components/shared/MediaField';

type ToastType = 'success' | 'error';
interface Toast { message: string; type: ToastType; id: number; }

function ToastContainer({ toasts }: { toasts: Toast[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 max-w-sm w-full px-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium backdrop-blur-sm animate-in slide-in-from-bottom-2 rtl',
            toast.type === 'success' && 'bg-emerald-600 text-white',
            toast.type === 'error' && 'bg-rose-600 text-white',
          )}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

function Card({ title, icon, children, className }: { title?: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('bg-white rounded-2xl card-shadow overflow-hidden border border-slate-100', className)}>
      {title && (
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-slate-100">
          {icon && <span className="text-indigo-600 flex-shrink-0">{icon}</span>}
          <h3 className="text-base font-semibold text-slate-800">{title}</h3>
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

function FormInput({ label, value, onChange, placeholder, dir, type = 'text', disabled, hint, error }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; dir?: 'ltr' | 'rtl' | 'auto'; type?: string;
  disabled?: boolean; hint?: string; error?: string;
}) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-sm font-medium text-slate-700">{label}</label>}
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} dir={dir} disabled={disabled}
        className={cn('w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 transition-all',
          'placeholder:text-slate-400', disabled && 'bg-slate-50 text-slate-400 cursor-not-allowed', error && 'border-rose-300 focus:ring-rose-500/20')} />
      {hint && !error && <p className="text-xs text-slate-400">{hint}</p>}
      {error && <p className="text-xs text-rose-500">{error}</p>}
    </div>
  );
}

function Button({ children, onClick, disabled, loading, loadingText, variant = 'primary', className }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; loading?: boolean; loadingText?: string; variant?: 'primary' | 'secondary' | 'outline'; className?: string;
}) {
  const base = 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed';
  const vars = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
    outline: 'border border-slate-200 text-slate-700 hover:bg-slate-50',
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled || loading} className={cn(base, vars[variant], className)}>
      {loading ? (<><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />{loadingText || 'در حال ذخیره...'}</>) : children}
    </button>
  );
}

type FormData = {
  site_title: string;
  site_tagline: string;
  logo_desktop_url: string;
  logo_mobile_url: string;
  favicon_url: string;
};

export function SiteSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [formData, setFormData] = useState<FormData>({
    site_title: '',
    site_tagline: '',
    logo_desktop_url: '',
    logo_mobile_url: '',
    favicon_url: '',
  });

  // useRef to always have latest formData in callbacks (avoid stale closure)
  const formDataRef = useRef(formData);
  formDataRef.current = formData;

  const showToast = useCallback((message: string, type: ToastType) => {
    const id = Date.now();
    setToasts((prev) => [...prev.slice(-4), { message, type, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const data = await adminApiFetch<{ site_settings: any }>('/admin/site-settings');
        if (data.site_settings) {
          const loaded: FormData = {
            site_title: data.site_settings.site_title || '',
            site_tagline: data.site_settings.site_tagline || '',
            logo_desktop_url: data.site_settings.logo_desktop_url || '',
            logo_mobile_url: data.site_settings.logo_mobile_url || '',
            favicon_url: data.site_settings.favicon_url || '',
          };
          setFormData(loaded);
        }
      } catch { showToast('خطا در بارگیری تنظیمات', 'error'); }
      finally { setLoading(false); }
    })();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    // Read from ref to guarantee latest state.
    // G22 — فقط کلیدهای مالکیت این تب (کارت‌های هدر و فوتر منتقل شدند):
    const current = formDataRef.current;
    const payload: Record<string, string> = {
      site_title: current.site_title,
      site_tagline: current.site_tagline,
      logo_desktop_url: current.logo_desktop_url,
      logo_mobile_url: current.logo_mobile_url,
      favicon_url: current.favicon_url,
    };
    console.log('SAVE PAYLOAD (site settings):', JSON.stringify(payload));
    try {
      await adminApiFetch('/admin/site-settings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('تنظیمات با موفقیت ذخیره شد', 'success');
    } catch { showToast('خطا در ذخیره تنظیمات', 'error'); }
    setSaving(false);
  };

  const handleLogoDesktopUpdate = useCallback((url: string) => {
    setFormData(prev => ({ ...prev, logo_desktop_url: url }));
  }, []);

  const handleLogoMobileUpdate = useCallback((url: string) => {
    setFormData(prev => ({ ...prev, logo_mobile_url: url }));
  }, []);

  const handleFaviconUpdate = useCallback((url: string) => {
    setFormData(prev => ({ ...prev, favicon_url: url }));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="تنظیمات عمومی سایت" subtitle="مدیریت لوگو، فاوآیکون و اطلاعات کلی سایت" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl p-5 card-shadow border border-slate-100">
              <div className="h-5 w-36 bg-slate-100 rounded animate-pulse mb-4" />
              <div className="space-y-3"><div className="h-10 bg-slate-100 rounded-lg animate-pulse" /><div className="h-10 bg-slate-100 rounded-lg animate-pulse" /></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="تنظیمات عمومی سایت" subtitle="مدیریت لوگو، فاوآیکون و اطلاعات کلی سایت" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 auto-rows-min">
        {/* اطلاعات کلی */}
        <Card title="اطلاعات کلی" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <FormInput label="عنوان سایت" value={formData.site_title} onChange={(v) => setFormData(prev => ({ ...prev, site_title: v }))} placeholder="آتیکو مارکت" dir="rtl" />
            <FormInput label="معرفی کوتاه" value={formData.site_tagline} onChange={(v) => setFormData(prev => ({ ...prev, site_tagline: v }))} placeholder="آتیکو مارکت | خریدی آسان و مطمئن" dir="rtl" />
          </div>
        </Card>

        {/* لوگو دسکتاپ */}
        <Card title="لوگو دسکتاپ" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <MediaField
              label="لوگو دسکتاپ"
              specKey="site-logo"
              value={formData.logo_desktop_url}
              onChange={handleLogoDesktopUpdate}
              hint="لوگو با پس‌زمینه شفاف — اگر خالی بود، هدر بدون لوگو نمایش داده می‌شود"
            />
          </div>
        </Card>

        {/* لوگو موبایل */}
        <Card title="لوگو موبایل" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <MediaField
              label="لوگو موبایل (اختیاری)"
              specKey="site-logo"
              value={formData.logo_mobile_url}
              onChange={handleLogoMobileUpdate}
              hint="اختیاری — اگر خالی باشد از لوگوی دسکتاپ استفاده می‌شود"
            />
          </div>
        </Card>

        {/* فاوآیکون */}
        <Card title="فاوآیکون" icon={<Globe className="w-5 h-5" />}>
          <div className="space-y-4">
            <MediaField
              label="فاوآیکون"
              specKey="favicon"
              value={formData.favicon_url}
              onChange={handleFaviconUpdate}
              hint="فرمت PNG یا ICO — ۵۱۲×۵۱۲ (استاندارد PWA)"
            />
          </div>
        </Card>

        {/* (G22) کارت‌های «اطلاعات تماس/درباره‌ما/سوشیال» به تب «مدیریت هدر و فوتر» منتقل شدند */}

        {/* (G22) کارت‌های «نمادهای اعتماد» و «روش پیشرفته» به تب «مدیریت هدر و فوتر» منتقل شدند */}
      </div>

      {/* Save Button — تنها مسیر POST */}
      <div className="flex items-center justify-end gap-3">
        <Button onClick={handleSave} disabled={saving} loading={saving} loadingText="در حال ذخیره..." variant="primary">
          <Save className="w-3.5 h-3.5" /> ذخیره تغییرات
        </Button>
      </div>

      <ToastContainer toasts={toasts} />
    </div>
  );
}