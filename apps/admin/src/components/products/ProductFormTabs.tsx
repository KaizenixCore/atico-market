import React from 'react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

export interface TabItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: string | number;
}

interface ProductFormTabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
}

export function ProductFormTabs({ tabs, activeTab, onChange }: ProductFormTabsProps) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // G60-C 2b.1 — active tab scrolls into view when it changes (single non-wrapping row).
    const row = rowRef.current;
    const active = row?.querySelector('[data-tab-active="true"]');
    if (row && active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTab]);

  return (
    <div
      ref={rowRef}
      role="tablist"
      aria-label="بخش‌های محصول"
      className="flex flex-nowrap items-center gap-1 min-w-0 overflow-x-auto [scrollbar-width:none]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-tab-active={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-2 text-[13px] font-medium rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:outline-offset-1',
              isActive
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-200'
                : 'text-slate-500 hover:text-slate-700 hover:bg-white/80 bg-white/40'
            )}
          >
            <Icon className="hidden 2xl:inline w-4 h-4 shrink-0" />
            {tab.label}
            {tab.badge !== undefined && tab.badge !== 0 && (
              <span
                className={cn(
                  'text-[11px] px-1.5 py-0.5 rounded-full font-bold min-w-[18px] text-center',
                  isActive ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-600'
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
