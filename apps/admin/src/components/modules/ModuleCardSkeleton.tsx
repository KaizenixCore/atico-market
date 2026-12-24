import React from 'react';

/**
 * اسکلتون کارت ماژول — هنگام لود اولیه نمایش داده می‌شود (نه اسپینر).
 */
export function ModuleCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="w-12 h-12 rounded-xl bg-slate-100 animate-pulse" />
        <div className="w-11 h-6 rounded-full bg-slate-100 animate-pulse" />
      </div>

      <div className="mt-4 h-4 w-1/2 bg-slate-100 rounded animate-pulse" />

      <div className="mt-3 space-y-2">
        <div className="h-3 w-full bg-slate-100 rounded animate-pulse" />
        <div className="h-3 w-4/5 bg-slate-100 rounded animate-pulse" />
      </div>

      <div className="mt-4 h-5 w-20 bg-slate-100 rounded-full animate-pulse" />
    </div>
  );
}