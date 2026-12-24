import React from 'react'
import { cn } from '@/lib/utils'
import type { PageStatus } from '@/types/pages'

const statusConfig: Record<PageStatus, { label: string; className: string; dotClass: string }> = {
  published: {
    label: 'منتشر شده',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
    dotClass: 'bg-emerald-500',
  },
  draft: {
    label: 'پیش‌نویس',
    className: 'bg-slate-100 text-slate-600 border border-slate-200',
    dotClass: 'bg-slate-400',
  },
  unpublished: {
    label: 'غیرفعال',
    className: 'bg-rose-50 text-rose-600 border border-rose-100',
    dotClass: 'bg-rose-500',
  },
}

interface PageStatusBadgeProps {
  status: PageStatus
  className?: string
}

export function PageStatusBadge({ status, className }: PageStatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.draft

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap',
        config.className,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', config.dotClass)} />
      {config.label}
    </span>
  )
}