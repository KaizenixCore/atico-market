import React, { useEffect, useState } from 'react';
import {
  Store,
  Globe,
  CreditCard,
  Truck,
  Key,
  Info,
  Save,
  ExternalLink,
  Shield,
  CheckCircle2,
  AlertCircle,
  Copy,
  Eye,
  EyeOff,
  Wifi,
  MessageSquare,
  Settings2,
} from 'lucide-react';
import { getAdminBackendUrl } from '@/lib/public-urls';
import { PageHeader } from '@/components/shared/PageHeader';
import { getRegions } from '@/lib/medusa-client';
import { toPersianDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MedusaRegion } from '@/types/medusa';
import { SiteSettingsPage } from './SiteSettingsPage';
import { HeaderFooterSettingsPage } from './HeaderFooterSettingsPage';
import { SmsSettingsPage } from './SmsSettingsPage';
import { ShippingMethodsPage } from './ShippingMethodsPage';
import { MaintenancePage } from './MaintenancePage';
import { PaymentSettingsPage } from '../components/payment/PaymentSettingsPage';

type TabId = 'store' | 'regions' | 'payment' | 'shipping' | 'api' | 'site-settings' | 'header-footer' | 'sms' | 'maintenance';

const tabs = [
  { id: 'store' as TabId, label: 'فروشگاه', icon: <Store className="w-4 h-4" /> },
  { id: 'regions' as TabId, label: 'منطقه‌ها', icon: <Globe className="w-4 h-4" /> },
  { id: 'payment' as TabId, label: 'پرداخت', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'shipping' as TabId, label: 'ارسال', icon: <Truck className="w-4 h-4" /> },
  { id: 'sms' as TabId, label: 'پیامک', icon: <MessageSquare className="w-4 h-4" /> },
  { id: 'maintenance' as TabId, label: 'حالت تعمیر', icon: <Settings2 className="w-4 h-4" /> },
  { id: 'api' as TabId, label: 'کلیدهای API', icon: <Key className="w-4 h-4" /> },
  { id: 'site-settings' as TabId, label: 'تنظیمات عمومی سایت', icon: <Globe className="w-4 h-4" /> },
  { id: 'header-footer' as TabId, label: 'مدیریت هدر و فوتر', icon: <Globe className="w-4 h-4" /> },
];

function StoreSettings() {
  const [storeName, setStoreName] = useState('آتیکو مارکت');
  const [storeEmail, setStoreEmail] = useState('info@aticomarket.ir');
  const [storePhone, setStorePhone] = useState('۰۲۱-۱۲۳۴۵۶۷۸');
  const [storeAddress, setStoreAddress] = useState('تهران، ایران');
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    await new Promise((r) => setTimeout(r, 1000));
    setIsSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="bg-white rounded-2xl p-6 card-shadow">
        <h3 className="text-base font-semibold text-slate-800 mb-5 pb-4 border-b border-slate-100">
          اطلاعات فروشگاه
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { label: 'نام فروشگاه', value: storeName, onChange: setStoreName, placeholder: 'آتیکو مارکت' },
            { label: 'ایمیل فروشگاه', value: storeEmail, onChange: setStoreEmail, placeholder: 'info@store.ir', dir: 'ltr' },
            { label: 'تلفن فروشگاه', value: storePhone, onChange: setStorePhone, placeholder: '۰۲۱-۱۲۳۴۵۶۷۸' },
            { label: 'آدرس فروشگاه', value: storeAddress, onChange: setStoreAddress, placeholder: 'تهران، ایران' },
          ].map((field) => (
            <div key={field.label} className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">{field.label}</label>
              <input
                type="text"
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                placeholder={field.placeholder}
                dir={field.dir as 'ltr' | undefined}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6 card-shadow">
        <h3 className="text-base font-semibold text-slate-800 mb-5 pb-4 border-b border-slate-100">
          لینک به بک‌اند Medusa
        </h3>
        <div className="space-y-3">
          <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            <div className="flex-1">
              <p className="text-xs font-medium text-slate-700">آدرس Backend</p>
              <p className="text-sm text-slate-500 font-mono" dir="ltr">
                {getAdminBackendUrl()}
              </p>
            </div>
            <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">
              متصل
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Info className="w-3.5 h-3.5 text-slate-400" />
            برای تغییر آدرس Backend، متغیر VITE_MEDUSA_BACKEND_URL را در فایل .env تنظیم کنید
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50"
        >
          {isSaving ? (
            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />در حال ذخیره...</>
          ) : (
            <><Save className="w-4 h-4" />ذخیره تنظیمات</>
          )}
        </button>
        {saved && (
          <span className="flex items-center gap-1.5 text-sm text-emerald-700">
            <CheckCircle2 className="w-4 h-4" />
            تنظیمات ذخیره شد!
          </span>
        )}
      </div>
    </form>
  );
}

function RegionsSettings() {
  const [regions, setRegions] = useState<MedusaRegion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getRegions().then((data) => {
      setRegions(data);
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl p-6 card-shadow">
        <div className="flex items-center justify-between mb-5 pb-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">منطقه‌های فروش</h3>
          <button className="inline-flex items-center gap-2 px-3 py-1.5 text-sm text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
            مدیریت در Medusa
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-16 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {regions.map((region) => (
              <div key={region.id} className="flex items-center justify-between p-4 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-indigo-50 rounded-xl flex items-center justify-center">
                    <Globe className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{region.name}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      ارز: <span className="font-mono uppercase">{region.currency_code}</span>
                      {' · '}
                      مالیات: {toPersianDigits(region.tax_rate)}٪
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {region.countries?.map((c) => (
                    <span key={c.id} className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full uppercase font-mono">
                      {c.iso_2}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PlaceholderSettings({ title, icon, description }: { title: string; icon: React.ReactNode; description: string }) {
  return (
    <div className="bg-white rounded-2xl p-6 card-shadow">
      <h3 className="text-base font-semibold text-slate-800 mb-5 pb-4 border-b border-slate-100">{title}</h3>
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mb-4 text-slate-400">
          {icon}
        </div>
        <p className="text-sm font-medium text-slate-600 mb-1">{title}</p>
        <p className="text-xs text-slate-400 max-w-sm">{description}</p>
        <div className="mt-4 flex items-center gap-2 text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-lg border border-amber-100">
          <AlertCircle className="w-3.5 h-3.5" />
          این بخش به زودی تکمیل می‌شود
        </div>
      </div>
    </div>
  );
}

function ApiKeysSettings() {
  const [showKey, setShowKey] = useState(false);
  const publishableKey = import.meta.env.VITE_MEDUSA_PUBLISHABLE_KEY || 'pk_test_...';
  const backendUrl = getAdminBackendUrl();

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl p-6 card-shadow">
        <h3 className="text-base font-semibold text-slate-800 mb-5 pb-4 border-b border-slate-100">
          متغیرهای محیطی
        </h3>
        <div className="space-y-4">
          {[
            {
              label: 'VITE_MEDUSA_BACKEND_URL',
              value: backendUrl,
              description: 'آدرس بک‌اند Medusa',
              isSecret: false,
            },
            {
              label: 'VITE_MEDUSA_PUBLISHABLE_KEY',
              value: publishableKey,
              description: 'کلید عمومی برای دسترسی به Store API',
              isSecret: true,
            },
          ].map((item) => (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700 font-mono">{item.label}</label>
                <span className="text-xs text-slate-400">{item.description}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <span className="text-sm text-slate-700 font-mono flex-1 truncate" dir="ltr">
                    {item.isSecret && !showKey
                      ? '•'.repeat(Math.min(item.value.length, 24))
                      : item.value}
                  </span>
                  {item.isSecret && (
                    <button
                      type="button"
                      onClick={() => setShowKey(!showKey)}
                      className="p-1 rounded text-slate-400 hover:text-slate-600 transition-colors mr-2"
                    >
                      {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(item.value)}
                  className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors"
                  title="کپی"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-100 rounded-2xl p-5">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-800 mb-1">نکته امنیتی</p>
            <p className="text-xs text-amber-700 leading-relaxed">
              کلیدهای Publishable Key فقط برای Store API استفاده می‌شوند و می‌توانند در فرانت‌اند قرار بگیرند.
              برای دسترسی به Admin API، باید از احراز هویت JWT استفاده کنید.
              هرگز Admin Secret Key را در فرانت‌اند قرار ندهید.
            </p>
            <div className="mt-3 space-y-1.5">
              <p className="text-xs font-medium text-amber-700">برای Admin API:</p>
              <pre className="text-xs bg-amber-100 text-amber-800 p-2 rounded-lg font-mono leading-relaxed" dir="ltr">{`POST /auth/user/emailpass
{ "email": "admin@store.ir", "password": "..." }
→ Returns JWT token
→ Use: Authorization: Bearer <token>`}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<TabId>('store');

  return (
    <div className="space-y-6">
      <PageHeader title="تنظیمات" subtitle="پیکربندی فروشگاه آتیکو مارکت" />

      <div className="flex flex-col sm:flex-row gap-6">
        {/* Sidebar Tabs */}
        <div className="sm:w-52 flex-shrink-0 sm:sticky sm:top-6 sm:self-start">
          <div className="bg-white rounded-2xl p-2 card-shadow sm:max-h-[calc(100vh-3rem)] sm:overflow-y-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-xl transition-all mb-0.5',
                  activeTab === tab.id
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                )}
              >
                <span className={activeTab === tab.id ? 'text-indigo-600' : 'text-slate-400'}>
                  {tab.icon}
                </span>
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="flex-1 min-w-0">
          {activeTab === 'store' && <StoreSettings />}
          {activeTab === 'regions' && <RegionsSettings />}
          {activeTab === 'payment' && <PaymentSettingsPage />}
          {activeTab === 'shipping' && <ShippingMethodsPage />}
          {activeTab === 'api' && <ApiKeysSettings />}
          {activeTab === 'site-settings' && <SiteSettingsPage />}
          {activeTab === 'header-footer' && <HeaderFooterSettingsPage />}
          {activeTab === 'sms' && <SmsSettingsPage />}
          {activeTab === 'maintenance' && <MaintenancePage />}
        </div>
      </div>
    </div>
  );
}
