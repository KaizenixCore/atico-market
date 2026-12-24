import React, { useState } from 'react';
import { Shield, Lock, Eye, EyeOff, Loader2, CheckCircle2, AlertCircle, KeyRound } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { cn } from '@/lib/utils';
import { changeAdminPassword } from '@/lib/medusa-client';

const inp = (err: boolean) =>
  cn(
    'w-full pr-11 pl-10 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
    err ? 'border-rose-300' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
  );

type ToastType = 'success' | 'error';
interface Toast { message: string; type: ToastType; id: number }

function PasswordField({
  label, value, onChange, show, onToggleShow, placeholder, err,
}: {
  label: string; value: string; onChange: (v: string) => void;
  show: boolean; onToggleShow: () => void; placeholder: string; err?: boolean;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
      <div className="relative">
        <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="new-password"
          className={inp(!!err)}
        />
        <button
          type="button"
          onClick={onToggleShow}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
          aria-label={show ? 'پنهان کردن رمز' : 'نمایش رمز'}
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

export function SecuritySettingsPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = (message: string, type: ToastType) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { message, type, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  };

  const clearForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError('');
    if (!currentPassword || !newPassword || !confirmPassword) {
      setFieldError('هر سه فیلد الزامی است');
      return;
    }
    if (newPassword.length < 8) {
      setFieldError('رمز جدید باید حداقل ۸ کاراکتر باشد');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldError('تکرار رمز جدید مطابقت ندارد');
      return;
    }

    setSaving(true);
    try {
      const result = await changeAdminPassword({ currentPassword, newPassword, confirmPassword });
      if (result?.success) {
        clearForm();
        pushToast('رمز عبور با موفقیت تغییر کرد', 'success');
      } else {
        pushToast(result?.message || 'تغییر رمز ناموفق بود', 'error');
      }
    } catch (err: any) {
      pushToast(
        err?.message === 'لطفاً دوباره وارد شوید'
          ? 'نشست شما منقضی شده؛ لطفاً دوباره وارد شوید'
          : err?.message || 'خطا در تغییر رمز عبور',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div dir="rtl">
      <PageHeader title="تنظیمات امنیتی" subtitle="تغییر رمز عبور حساب کاربری شما" />

      {toasts.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 max-w-sm w-full px-4">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={cn(
                'flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium rtl',
                toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
              )}
            >
              {toast.type === 'success'
                ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
              <span>{toast.message}</span>
            </div>
          ))}
        </div>
      )}

      <div className="max-w-2xl">
        <div className="bg-white rounded-2xl p-6 card-shadow">
          <div className="flex items-start gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-800">تغییر رمز عبور</h2>
              <p className="text-xs text-slate-500 mt-1">
                برای امنیت بیشتر، پس از تغییر رمز دوباره وارد حساب شوید.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <PasswordField
              label="رمز فعلی"
              value={currentPassword}
              onChange={setCurrentPassword}
              show={showCurrent}
              onToggleShow={() => setShowCurrent((s) => !s)}
              placeholder="رمز عبور فعلی"
              err={!!fieldError && !currentPassword}
            />
            <PasswordField
              label="رمز جدید"
              value={newPassword}
              onChange={setNewPassword}
              show={showNew}
              onToggleShow={() => setShowNew((s) => !s)}
              placeholder="حداقل ۸ کاراکتر"
              err={!!fieldError && newPassword.length > 0 && newPassword.length < 8}
            />
            <PasswordField
              label="تکرار رمز جدید"
              value={confirmPassword}
              onChange={setConfirmPassword}
              show={showConfirm}
              onToggleShow={() => setShowConfirm((s) => !s)}
              placeholder="دوباره رمز جدید را وارد کنید"
              err={!!fieldError && confirmPassword.length > 0 && newPassword !== confirmPassword}
            />

            {fieldError && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-100 p-3 text-rose-700">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <p className="text-sm leading-6">{fieldError}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving
                ? <><Loader2 className="w-4 h-4 animate-spin" />در حال ذخیره...</>
                : <><Shield className="w-4 h-4" />تغییر رمز عبور</>}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

