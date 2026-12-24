import React, { Suspense } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Home, FileText, Newspaper } from 'lucide-react';
import { cn } from '@/lib/utils';

const TABS = [
  { to: '/content/home', label: 'صفحهٔ اصلی', icon: <Home className="w-4 h-4" /> },
  { to: '/content/pages', label: 'برگه‌ها', icon: <FileText className="w-4 h-4" /> },
  { to: '/content/blog', label: 'وبلاگ', icon: <Newspaper className="w-4 h-4" /> },
];

export function ContentLayout() {
  const location = useLocation();
  const activeIndex = TABS.findIndex((t) => location.pathname.startsWith(t.to));

  return (
    <div dir="rtl">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-slate-900 mb-3">مدیریت محتوا</h1>
        {/* Tab bar — sync URL, no full reload */}
        <div
          role="tablist"
          aria-label="بخش‌های مدیریت محتوا"
          className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto scroll-smooth scroll-snap-x"
        >
          {TABS.map((tab, i) => (
            <NavLink
              key={tab.to}
              role="tab"
              to={tab.to}
              aria-selected={i === activeIndex}
              className={cn(
                'relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500',
                i === activeIndex ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-800'
              )}
            >
              {tab.icon}
              {tab.label}
              {/* Indicator — transform-based, not width/left */}
              <span
                className={cn(
                  'absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-full transition-transform duration-200 origin-center',
                  i === activeIndex ? 'scale-x-100' : 'scale-x-0'
                )}
              />
            </NavLink>
          ))}
        </div>
      </div>

      <Suspense
        fallback={
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-pulse">
            <div className="lg:col-span-2 space-y-4">
              {[0, 1, 2, 3].map((i) => <div key={i} className="bg-slate-100 rounded-2xl h-20" />)}
            </div>
            <div className="space-y-4">
              <div className="bg-slate-100 rounded-2xl h-40" />
              <div className="bg-slate-100 rounded-2xl h-12" />
            </div>
          </div>
        }
      >
        <Outlet />
      </Suspense>
    </div>
  );
}