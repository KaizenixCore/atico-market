import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { MobileSidebar } from './MobileSidebar';
import { ModulesProvider } from '@/lib/modules-context';

export function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <ModulesProvider>
      {/* G60-C 2b.2 — sticky-stack CSS vars defined ONCE here; consumed by the
          topbar (--topbar-h) and the product page header bar (--pagebar-h). */}
      <div
        className="flex h-screen overflow-hidden bg-slate-50"
        dir="rtl"
        style={{ '--topbar-h': '4rem', '--pagebar-h': '3.5rem' } as React.CSSProperties}
      >
        {/* Desktop Sidebar — right side due to RTL */}
        <div className="hidden lg:flex flex-shrink-0">
          <Sidebar />
        </div>

        {/* Mobile Sidebar */}
        <MobileSidebar
          isOpen={mobileOpen}
          onClose={() => setMobileOpen(false)}
        />

        {/* Main Content — the topbar lives INSIDE the scroll container so sticky
            offsets (top-[var(--topbar-h)]) are viewport-relative and the header
            bar sits flush under the topbar. */}
        <div className="flex flex-col flex-1 min-w-0 overflow-y-auto">
          {/* Topbar */}
          <Topbar onMenuClick={() => setMobileOpen(true)} />

          {/* Page Content */}
          <main className="flex-1">
            <div className="p-4 sm:p-6 lg:p-8 max-w-screen-2xl mx-auto">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </ModulesProvider>
  );
}
