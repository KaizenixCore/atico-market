import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Newspaper, FolderTree } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * G48 — sub-nav inside the «وبلاگ» tab: posts list / categories manager.
 * Mirrors the ContentLayout tab-bar pattern (URL-synced NavLink + transform-based
 * indicator, RTL-safe, scrollable on mobile).
 */
const SUB_TABS = [
  { to: '/content/blog', label: 'پست‌ها', icon: <Newspaper className="w-4 h-4" /> },
  { to: '/content/blog/categories', label: 'دسته‌ها', icon: <FolderTree className="w-4 h-4" /> },
]

export function BlogSubnav() {
  const location = useLocation()
  // Longest match wins so /content/blog/categories does not light up «پست‌ها».
  const activeIndex = SUB_TABS.reduce(
    (best, tab, i) => (location.pathname.startsWith(tab.to) && tab.to.length > (SUB_TABS[best]?.to.length || 0) ? i : best),
    0
  )

  return (
    <div
      role="tablist"
      aria-label="بخش‌های وبلاگ"
      className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto scroll-smooth"
    >
      {SUB_TABS.map((tab, i) => (
        <NavLink
          key={tab.to}
          role="tab"
          to={tab.to}
          end={tab.to === '/content/blog'}
          aria-selected={i === activeIndex}
          className={cn(
            'relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500',
            i === activeIndex ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-800'
          )}
        >
          {tab.icon}
          {tab.label}
          <span
            className={cn(
              'absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-full transition-transform duration-200 origin-center',
              i === activeIndex ? 'scale-x-100' : 'scale-x-0'
            )}
          />
        </NavLink>
      ))}
    </div>
  )
}
