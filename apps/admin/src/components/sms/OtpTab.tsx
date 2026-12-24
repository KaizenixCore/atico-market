// ─── G50 — تب OTP (منطق OTP تغییر نمی‌کند؛ فقط چیدمان) ───────────────────────
import React from 'react';
import { Shield, KeyRound } from 'lucide-react';
import { Card, Toggle, FormNumberInput } from './ui';
import type { SmsSettings } from '@/lib/sms/types';

export function OtpTab({
  settings,
  onPatchOtp,
  disabled,
}: {
  settings: SmsSettings;
  onPatchOtp: (patch: Partial<SmsSettings['otp']>) => void;
  disabled: boolean;
}) {
  const otp = settings.otp;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <Card title="تنظیمات OTP" subtitle="پارامترهای کد یکبار مصرف ورود" icon={<Shield className="w-5 h-5" />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
          <FormNumberInput
            label="طول کد"
            value={otp.codeLength}
            onChange={(v) => onPatchOtp({ codeLength: v })}
            min={4}
            max={8}
            disabled={disabled}
            hint="تعداد ارقام کد"
          />
          <FormNumberInput
            label="مدت اعتبار (ثانیه)"
            value={otp.validitySeconds}
            onChange={(v) => onPatchOtp({ validitySeconds: v })}
            min={30}
            max={600}
            disabled={disabled}
            hint="بعد از این مدت کد منقضی می‌شود"
          />
          <FormNumberInput
            label="فاصلهٔ ارسال مجدد (ثانیه)"
            value={otp.resendWaitSeconds}
            onChange={(v) => onPatchOtp({ resendWaitSeconds: v })}
            min={30}
            max={300}
            disabled={disabled}
            hint="زمان انتظار تا درخواست بعدی"
          />
          <FormNumberInput
            label="حداکثر تلاش ناموفق"
            value={otp.maxFailedAttempts}
            onChange={(v) => onPatchOtp({ maxFailedAttempts: v })}
            min={1}
            max={20}
            disabled={disabled}
            hint="بعد از این تعداد قفل موقت"
          />
        </div>

        <hr className="my-4 border-slate-100" />

        <div className="grid grid-cols-1 gap-2">
          <Toggle
            ariaLabel="محدودیت ارسال مجدد"
            label="محدودیت ارسال مجدد"
            description="جلوگیری از ارسال مکرر کد برای یک شماره"
            checked={otp.resendLimitEnabled}
            onChange={(v) => onPatchOtp({ resendLimitEnabled: v })}
            disabled={disabled}
          />
          <Toggle
            ariaLabel="محدودیت تلاش ناموفق"
            label="محدودیت تلاش ناموفق"
            description="قفل موقت پس از تلاش‌های ناموفق متوالی"
            checked={otp.failedAttemptLimitEnabled}
            onChange={(v) => onPatchOtp({ failedAttemptLimitEnabled: v })}
            disabled={disabled}
          />
        </div>
      </Card>

      <Card title="پترن ورود" subtitle="کد پترن OTP در IPPanel" icon={<KeyRound className="w-5 h-5" />}>
        <div className="rounded-xl bg-slate-50 px-4 py-3">
          <p className="text-xs text-slate-500 mb-1">کد پترن فعلی (از تب «رویدادها و پترن‌ها» قابل ویرایش است)</p>
          <p className="font-mono text-sm text-slate-800" dir="ltr">
            {settings.events?.otp_login?.ippanel_pattern_code || '—'}
          </p>
        </div>
        <p className="mt-3 text-xs text-slate-500 leading-relaxed">
          متغیر پترن ورود در سمت سرور ثابت روی <span className="font-mono" dir="ltr">code</span> است. تغییر منطق OTP در
          این نسخه انجام نمی‌شود تا ورود کاربران دست‌نخورده بماند.
        </p>
      </Card>
    </div>
  );
}
