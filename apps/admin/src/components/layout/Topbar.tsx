import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  Menu,
  ChevronDown,
  User,
  LogOut,
  Settings,
  Shield,
  ExternalLink,
  Sun,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getStorefrontUrl } from '@/lib/storefront';
import { getAdminBackendUrl } from '@/lib/public-urls';

interface TopbarProps {
  onMenuClick: () => void;
}

const MEDUSA_BACKEND_URL = getAdminBackendUrl();

const notifications = [
  {
    id: 1,
    title: 'سفارش جدید',
    message: 'یک سفارش جدید #۱۰۰۵ ثبت شد',
    time: '۵ دقیقه پیش',
    unread: true,
  },
  {
    id: 2,
    title: 'موجودی کم',
    message: 'محصول «جوراب ورزشی نایک» کمتر از ۵ عدد موجود است',
    time: '۲ ساعت پیش',
    unread: true,
  },
  {
    id: 3,
    title: 'نظر جدید',
    message: 'یک نظر جدید برای «کفش نایک ایر مکس» ثبت شد',
    time: '۱ روز پیش',
    unread: false,
  },
];

export function Topbar({ onMenuClick }: TopbarProps) {
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => n.unread).length;

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }

      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();

    const q = searchQuery.trim();

    if (q) {
      navigate(`/products?q=${encodeURIComponent(q)}`);
      setShowNotifications(false);
      setShowUserMenu(false);
    }
  };

  const clearAuthStorage = () => {
    /**
     * این‌ها برای اینه که هر توکنی که توی medusa-client ذخیره کردی پاک بشه.
     * حتی اگر اسم دقیقش فرق داشته باشه، پاک کردن این‌ها ضرری نداره.
     */
    const keysToRemove = [
      'token',
      'auth_token',
      'medusa_token',
      'medusa_admin_token',
      'admin_token',
      'access_token',
      'jwt',
      'user',
      'admin_user',
    ];

    keysToRemove.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });

    /**
     * اگر در medusa-client توکن با اسم دیگری ذخیره شده باشد،
     * این بخش هر چیزی که اسمش شامل medusa/auth/token/admin باشد را هم پاک می‌کند.
     */
    Object.keys(localStorage).forEach((key) => {
      const normalizedKey = key.toLowerCase();

      if (
        normalizedKey.includes('medusa') ||
        normalizedKey.includes('auth') ||
        normalizedKey.includes('token') ||
        normalizedKey.includes('admin')
      ) {
        localStorage.removeItem(key);
      }
    });

    Object.keys(sessionStorage).forEach((key) => {
      const normalizedKey = key.toLowerCase();

      if (
        normalizedKey.includes('medusa') ||
        normalizedKey.includes('auth') ||
        normalizedKey.includes('token') ||
        normalizedKey.includes('admin')
      ) {
        sessionStorage.removeItem(key);
      }
    });
  };

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);

      /**
       * این درخواست برای حذف session سمت Medusa است.
       * اگر 401 داد هم مهم نیست؛ چون توکن سمت فرانت را پاک می‌کنیم.
       */
      await fetch(`${MEDUSA_BACKEND_URL}/auth/session`, {
        method: 'DELETE',
        credentials: 'include',
      }).catch(() => null);

      clearAuthStorage();

      setShowUserMenu(false);
      setShowNotifications(false);

      /**
       * اگر صفحه login داشته باشی می‌ره /login.
       * اگر هنوز login نداری، بعداً برات می‌سازیم.
       */
      navigate('/login', { replace: true });

      /**
       * برای اینکه تمام stateهای قبلی پاک شود.
       */
      setTimeout(() => {
        window.location.href = '/login';
      }, 100);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleOpenStore = () => {
    /**
     * اگر storefront تو روی پورت 8000 یا 3000 است، اینجا تنظیم کن.
     * فعلاً حالت امن گذاشتم.
     */
    window.open(getStorefrontUrl(), '_blank', 'noopener,noreferrer');
    setShowUserMenu(false);
  };

  return (
    <header className="h-[var(--topbar-h)] bg-white border-b border-slate-200 flex items-center px-4 sm:px-6 gap-3 sticky top-0 z-30">
      {/* Mobile Menu Button */}
      <button
        type="button"
        onClick={onMenuClick}
        className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0"
        aria-label="باز کردن منو"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Search */}
      <form onSubmit={handleSearch} className="flex-1 max-w-md">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در محصولات، سفارش‌ها..."
            className="w-full pl-4 pr-10 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 placeholder:text-slate-400 text-slate-700 transition-all"
          />
        </div>
      </form>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Actions */}
      <div className="flex items-center gap-1.5">
        {/* Theme Toggle placeholder */}
        <button
          type="button"
          className="p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors hidden sm:flex"
          aria-label="تغییر تم"
        >
          <Sun className="w-4 h-4" />
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setShowNotifications((prev) => !prev);
              setShowUserMenu(false);
            }}
            className={cn(
              'relative p-2 rounded-lg transition-colors',
              showNotifications
                ? 'bg-indigo-50 text-indigo-600'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
            )}
            aria-label="اعلان‌ها"
          >
            <Bell className="w-4 h-4" />

            {unreadCount > 0 && (
              <span className="absolute top-1 left-1 w-4 h-4 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown */}
          {showNotifications && (
            <div className="absolute left-0 top-11 w-80 bg-white rounded-2xl shadow-lg border border-slate-100 overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">اعلان‌ها</h3>

                <span className="text-xs px-2 py-0.5 bg-rose-100 text-rose-600 rounded-full font-medium">
                  {unreadCount} جدید
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto">
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={cn(
                      'px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer border-b border-slate-50',
                      notif.unread && 'bg-indigo-50/40'
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={cn(
                          'w-2 h-2 rounded-full flex-shrink-0 mt-1.5',
                          notif.unread ? 'bg-indigo-500' : 'bg-transparent'
                        )}
                      />

                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800">
                          {notif.title}
                        </p>

                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                          {notif.message}
                        </p>

                        <p className="text-xs text-slate-400 mt-1">
                          {notif.time}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="px-4 py-2.5 border-t border-slate-100">
                <button
                  type="button"
                  className="w-full text-center text-xs text-indigo-600 font-medium hover:text-indigo-700 transition-colors"
                >
                  مشاهده همه اعلان‌ها
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Menu */}
        <div className="relative" ref={userRef}>
          <button
            type="button"
            onClick={() => {
              setShowUserMenu((prev) => !prev);
              setShowNotifications(false);
            }}
            className={cn(
              'flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-xl transition-colors',
              showUserMenu ? 'bg-indigo-50' : 'hover:bg-slate-100'
            )}
            aria-label="منوی کاربر"
          >
            <div className="w-7 h-7 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-lg flex items-center justify-center text-white text-xs font-bold">
              م
            </div>

            <span className="text-sm font-medium text-slate-700 hidden sm:block">
              مدیر
            </span>

            <ChevronDown
              className={cn(
                'w-3.5 h-3.5 text-slate-400 transition-transform hidden sm:block',
                showUserMenu && 'rotate-180'
              )}
            />
          </button>

          {/* User Dropdown */}
          {showUserMenu && (
            <div className="absolute left-0 top-11 w-52 bg-white rounded-2xl shadow-lg border border-slate-100 overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-800">
                  مدیر سیستم
                </p>
              </div>

              <div className="p-1.5">
                {[
                  {
                    icon: <User className="w-4 h-4" />,
                    label: 'پروفایل من',
                    href: '/profile',
                  },
                  {
                    icon: <Settings className="w-4 h-4" />,
                    label: 'تنظیمات',
                    href: '/settings',
                  },
                  {
                    icon: <Shield className="w-4 h-4" />,
                    label: 'تنظیمات امنیتی',
                    href: '/settings/security',
                  },
                  {
                    icon: <ExternalLink className="w-4 h-4" />,
                    label: 'مشاهده فروشگاه',
                    action: handleOpenStore,
                  },
                ].map((item) => (
                  <button
                    type="button"
                    key={item.label}
                    onClick={() => {
                      if (item.action) {
                        item.action();
                        return;
                      }

                      if (item.href) {
                        navigate(item.href);
                      }

                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors"
                  >
                    <span className="text-slate-400">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="p-1.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors',
                    isLoggingOut
                      ? 'text-slate-400 bg-slate-50 cursor-not-allowed'
                      : 'text-rose-600 hover:bg-rose-50'
                  )}
                >
                  <LogOut className="w-4 h-4" />
                  {isLoggingOut ? 'در حال خروج...' : 'خروج از حساب'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
