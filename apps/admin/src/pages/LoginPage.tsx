import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  KeyRound,
  LogIn,
  Loader2,
  Eye,
  EyeOff,
  Store,
  AlertCircle,
  PackageSearch,
  LineChart,
  Languages,
} from 'lucide-react';
import { getAdminBackendUrl } from '@/lib/public-urls';

const MEDUSA_BACKEND_URL = getAdminBackendUrl();

const REMEMBERED_EMAIL_KEY = 'atico_admin_email';

export function LoginPage() {
  const navigate = useNavigate();

  const [email, setEmail] = useState(
    () =>
      typeof window !== 'undefined'
        ? localStorage.getItem(REMEMBERED_EMAIL_KEY) || ''
        : ''
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  /** شناسهٔ پایدار و یکتا برای هر خطای جدید — جلوگیری از duplicate React key */
  const [errorId, setErrorId] = useState(0);
  const [capsLockOn, setCapsLockOn] = useState(false);
  /** قفل submit هم‌زمان (به‌علاوهٔ disabled دکمه) */
  const submittingRef = useRef(false);

  // متادیتا: عنوان صفحهٔ لاگین (بدون افشای فنی)
  useEffect(() => {
    document.title = 'ورود | آتیکو مارکت';
    return () => {
      document.title = 'آتیکو مارکت | پنل مدیریت';
    };
  }, []);

  // یادآوری ایمیل — فقط ایمیل، هرگز رمز
  useEffect(() => {
    const t = setTimeout(() => {
      if (email.trim()) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
      }
    }, 400);
    return () => clearTimeout(t);
  }, [email]);

  const saveToken = (token: string) => {
    /**
     * چند اسم مختلف ذخیره می‌کنیم تا اگر medusa-client
     * از یکی از این کلیدها استفاده کرد، مشکلی نداشته باشیم.
     */
    localStorage.setItem('medusa_admin_token', token);
    localStorage.setItem('admin_token', token);
    localStorage.setItem('auth_token', token);
    localStorage.setItem('token', token);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    // جلوگیری از submit هم‌زمان (double-click / Enter فوری)
    if (submittingRef.current) return;
    submittingRef.current = true;

    setErrorMessage('');

    const cleanEmail = email.trim();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
      setErrorMessage('لطفاً ایمیل و رمز عبور را وارد کنید.');
      setErrorId((n) => n + 1);
      submittingRef.current = false;
      return;
    }

    try {
      setIsLoading(true);

      const response = await fetch(`${MEDUSA_BACKEND_URL}/auth/user/emailpass`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          email: cleanEmail,
          password: cleanPassword,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        // ۴۰۱/۴۲۲ = احراز هویت ناموفق؛ خطاهای دیگر، خطای سرور/شبکه است.
        if (response.status === 401 || response.status === 422) {
          throw new Error('ایمیل یا رمز عبور اشتباه است.');
        }
        throw new Error(
          `خطای سرور (${response.status}) — ورود در حال حاضر ممکن نیست. بعداً تلاش کنید.`
        );
      }

      if (!data?.token) {
        throw new Error('توکن ورود از سرور دریافت نشد.');
      }

      saveToken(data.token);

      /**
       * رفتن به داشبورد
       */
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Login error:', error);

      // خطای شبکه (CSP block، سرور قطع، DNS) را از خطای احراز هویت جدا کن.
      const isNetworkError =
        error instanceof TypeError && error.message.includes('Failed to fetch');

      const message = isNetworkError
        ? 'ارتباط با سرور برقرار نشد. اتصال شبکه یا در دسترس بودن سرور را بررسی کنید.'
        : error instanceof Error
          ? error.message
          : 'خطایی در ورود رخ داد. دوباره تلاش کنید.';

      setErrorMessage(message);
      setErrorId((n) => n + 1);
    } finally {
      setIsLoading(false);
      submittingRef.current = false;
    }
  };

  const handleCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  return (
    <>
      <style>{`
        @keyframes login-card-enter {
          from { opacity: 0; transform: translateY(24px) scale(0.98); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes login-fade-in {
          from { opacity: 0; transform: translateY(-4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes login-shake {
          0%,100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
        .login-card-enter { animation: login-card-enter 0.45s ease-out both; }
        .login-error-fade { animation: login-fade-in 0.3s ease-out both; }
        .login-shake { animation: login-shake 0.3s ease-in-out both; }
        .login-eye-btn svg { transition: transform 0.25s ease, opacity 0.2s ease; }
        .login-eye-btn:hover svg { transform: scale(1.15); opacity: 0.85; }
        .login-submit { transition: transform 0.18s ease, box-shadow 0.25s ease; }
        .login-submit:hover:not(:disabled) { transform: scale(1.025); box-shadow: 0 10px 30px -6px rgba(129,140,248,0.55); }
        .login-submit:active:not(:disabled) { transform: scale(0.985); }
        @media (prefers-reduced-motion: reduce) {
          .login-card-enter, .login-error-fade, .login-shake { animation: none; }
        }
      `}</style>

      <div
        dir="rtl"
        className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-6 relative overflow-hidden"
      >
        {/* Background */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(99,102,241,0.35),_transparent_35%),radial-gradient(circle_at_bottom_left,_rgba(16,185,129,0.18),_transparent_30%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,_rgba(15,23,42,0.65),_rgba(15,23,42,1))]" />

        <div className="relative w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          {/* Intro */}
          <div className="hidden lg:block text-white">
            <h1 className="text-4xl font-extrabold leading-tight mb-2">آتیکو مارکت</h1>
            <p className="text-indigo-300 text-lg font-medium mb-6">مرکز مدیریت فروشگاه</p>

            <p className="text-slate-300 leading-8 max-w-md">
              محصولات، سفارش‌ها، مشتریان و گزارش‌های فروش — همه در یک
              جای واحد، سریع و کاملاً فارسی.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-3 max-w-md">
              <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/10 p-4 backdrop-blur">
                <PackageSearch className="w-6 h-6 text-indigo-300 flex-shrink-0" />
                <p className="text-sm text-slate-200">مدیریت یک‌جای محصولات و سفارش‌ها</p>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/10 p-4 backdrop-blur">
                <LineChart className="w-6 h-6 text-indigo-300 flex-shrink-0" />
                <p className="text-sm text-slate-200">گزارش فروش لحظه‌ای</p>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/10 p-4 backdrop-blur">
                <Languages className="w-6 h-6 text-indigo-300 flex-shrink-0" />
                <p className="text-sm text-slate-200">کاملاً فارسی و راست‌به‌چپ</p>
              </div>
            </div>
          </div>
{/* Login Card — Glassmorphism */}
          <div className="w-full max-w-md mx-auto login-card-enter">
            <div className="bg-white/70 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/40 overflow-hidden">
              <div className="p-6 sm:p-8">
                <div className="flex items-center gap-3 mb-7">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-lg">
                    <Store className="w-6 h-6" />
                  </div>

                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900">خوش آمدید</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      برای ادامه، اطلاعات حساب مدیریت خود را وارد کنید.
                    </p>
                  </div>
                </div>

                {errorMessage && (
                  <div key={`login-error-${errorId}`} className="login-error-fade mb-4 flex items-start gap-2 rounded-2xl bg-rose-500/15 border border-rose-300/50 p-3 text-rose-600 backdrop-blur">
                    <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <p className="text-sm leading-6">{errorMessage}</p>
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-3">
                  <div>
                    <label htmlFor="admin-email" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      ایمیل
                    </label>
                    <div className="relative">
                      <Mail className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        id="admin-email"
                        name="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="username"
                        aria-label="ایمیل"
                        aria-invalid={!!errorMessage}
                        className="w-full pr-11 pl-4 py-3 rounded-2xl border border-slate-200 bg-white/80 text-slate-800 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-400 transition"
                      />
                    </div>
                  </div>
<div>
                    <label htmlFor="admin-password" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      رمز عبور
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        id="admin-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={handleCapsLock}
                        onKeyDown={handleCapsLock}
                        onBlur={() => setCapsLockOn(false)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        aria-label="رمز عبور"
                        aria-invalid={!!errorMessage}
                        className="w-full pr-11 pl-12 py-3 rounded-2xl border border-slate-200 bg-white/80 text-slate-800 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-400 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="login-eye-btn absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label="نمایش رمز عبور"
                      >
                        {showPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                    {capsLockOn && (
                      <p className="mt-1.5 text-xs text-amber-600">Caps Lock روشن است</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="login-submit w-full mt-1 py-3 rounded-2xl bg-gradient-to-l from-indigo-600 to-violet-600 text-white font-bold shadow-lg shadow-indigo-500/25 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isLoading ? (
                      <><Loader2 className="w-5 h-5 animate-spin" />در حال بررسی…</>
                    ) : (
                      <><LogIn className="w-5 h-5" />ورود</>
                    )}
                  </button>
                </form>
              </div>

              <div className="px-6 sm:px-8 py-4 bg-slate-50/60 border-t border-white/30">
                <p className="text-xs text-center text-slate-400">
                  © ۱۴۰۵ آتیکو مارکت — تمامی حقوق محفوظ است.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}