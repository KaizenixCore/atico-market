import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  FolderTree,
  Settings,
  ChevronLeft,
  Store,
  TrendingUp,
  X,
  Palette,
  ClipboardList,
  Puzzle,
  Home,
  Truck,
  ClipboardEdit,
  MessageCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useModules } from '@/lib/modules-context';
import { ROUTES } from '@/lib/routes-paths';

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: string;
}

interface NavGroup {
  label?: string;
  items: NavItem[];
}

// F9-v2 — single menu item for the whole content area; actual place after Dashboard.
const CONTENT_NAV_ITEM: NavItem = {
  label: 'مدیریت محتوا',
  href: '/content',
  icon: <Home className="w-5 h-5" />,
};

// D7 — local preview override so the owner can see the menu without a rebuild,
// even while the `content_engine` module flag is still OFF. Never forces the menu
// for real users unless the flag is active.
function contentMenuVisible(isModuleActive: (k: string) => boolean): boolean {
  if (isModuleActive('content_engine')) return true;
  if (typeof window !== 'undefined' && window.localStorage.getItem('atico_content_preview') === '1') {
    return true;
  }
  return false;
}

const navGroups: NavGroup[] = [
  {
    label: 'اصلی',
    items: [
      { label: 'داشبورد', href: '/', icon: <LayoutDashboard className="w-5 h-5" /> },
    ],
  },
  {
    label: 'فروشگاه',
    items: [
      { label: 'محصولات', href: '/products', icon: <Package className="w-5 h-5" /> },
      { label: 'ویرایش گروهی محصولات', href: '/products/bulk', icon: <ClipboardEdit className="w-5 h-5" /> },
      { label: 'سفارش‌ها', href: '/orders', icon: <ShoppingCart className="w-5 h-5" />, badge: '۵' },
      { label: 'مشتریان', href: '/customers', icon: <Users className="w-5 h-5" /> },
      { label: 'دسته‌بندی‌ها', href: '/categories', icon: <FolderTree className="w-5 h-5" /> },
      { label: 'برندها', href: '/brands', icon: <Store className="w-5 h-5" /> },
      { label: 'متغیرها', href: '/variants', icon: <Palette className="w-5 h-5" /> },
      { label: 'مشخصات فنی', href: '/spec-attributes', icon: <ClipboardList className="w-5 h-5" /> },
      { label: 'تامین‌کننده‌ها', href: ROUTES.suppliers, icon: <Truck className="w-5 h-5" /> },
    ],
  },
  {
    label: 'پشتیبانی',
    items: [
      { label: 'چت و پشتیبانی', href: ROUTES.chatbot, icon: <MessageCircle className="w-5 h-5" /> },
    ],
  },
  {
    label: 'تحلیل',
    items: [
      { label: 'گزارش‌ها', href: '/reports', icon: <TrendingUp className="w-5 h-5" /> },
    ],
  },
  {
    label: 'سیستم',
    items: [
      { label: 'تنظیمات', href: '/settings', icon: <Settings className="w-5 h-5" /> },
      { label: 'ماژول‌ها', href: '/modules', icon: <Puzzle className="w-5 h-5" /> },
    ],
  },
];



interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  isMobile?: boolean;
}

export function Sidebar({ isOpen = true, onClose, isMobile = false }: SidebarProps) {
  const location = useLocation();
  const { isModuleActive } = useModules();
  const showContent = contentMenuVisible(isModuleActive);

  // Inject the single content item right after the 'اصلی' (Dashboard) group.
  const groups: NavGroup[] = [];
  for (const group of navGroups) {
    groups.push(group);
    if (showContent && group.label === 'اصلی') {
      groups.push({ label: 'محتوا', items: [CONTENT_NAV_ITEM] });
    }
  }

  return (
    <aside
      className={cn(
        'flex flex-col h-full bg-white border-l border-slate-200',
        isMobile ? 'w-72' : 'w-64',
      )}
    >
      {/* Logo */}
      <div className="flex items-center justify-between p-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 gradient-indigo rounded-xl flex items-center justify-center shadow-sm">
            <Store className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">آتیکو مارکت</h1>
            <p className="text-xs text-slate-500">پنل مدیریت</p>
          </div>
        </div>
        {isMobile && onClose && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 overflow-y-auto space-y-4">
        {groups.map((group) => (
          <div key={group.label || 'main'}>
            {group.label && (
              <p className="px-3 mb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                // G61-S4a change #10: on /products/bulk ONLY the bulk item is
                // active — «محصولات» matches exactly, never via startsWith.
                const isActive =
                  item.href === '/'
                    ? location.pathname === '/'
                    : item.href === '/products'
                      ? location.pathname === '/products'
                      : location.pathname.startsWith(item.href);

                return (
                  <NavLink
                    key={item.href}
                    to={item.href}
                    onClick={isMobile && onClose ? onClose : undefined}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    )}
                  >
                    <span className={cn(
                      'flex-shrink-0 transition-colors',
                      isActive ? 'text-indigo-600' : 'text-slate-400'
                    )}>
                      {item.icon}
                    </span>
                    <span className="flex-1">{item.label}</span>
                    {item.badge && (
                      <span className={cn(
                        'text-[10px] min-w-4 h-4 px-1 rounded-full font-bold flex items-center justify-center',
                        isActive
                          ? 'bg-indigo-200 text-indigo-800'
                          : 'bg-rose-100 text-rose-600'
                      )}>
                        {item.badge}
                      </span>
                    )}
                    {isActive && (
                      <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-slate-100">
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-gradient-to-l from-indigo-50 to-violet-50">
          <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
            م
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-800 truncate">مدیر سیستم</p>
            <p className="text-xs text-slate-500 truncate">admin@aticomarket.ir</p>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-slate-400 mt-3">
          © ۱۴۰۵ آتیکو مارکت
        </p>
      </div>
    </aside>
  );
}