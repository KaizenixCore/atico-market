import React from 'react'
import { X } from 'lucide-react'

interface DrawerProps {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
  wide?: boolean
}

/** G60-B — reusable RTL drawer for the suppliers module. */
export function Drawer({ title, subtitle, onClose, children, footer, wide }: DrawerProps) {
  return (
    <div className="fixed inset-0 z-50 flex justify-start">
      <div
        className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div
        dir="rtl"
        className={`relative bg-white h-full w-full ${wide ? 'max-w-2xl' : 'max-w-md'} shadow-2xl flex flex-col`}
      >
        <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="p-4 border-t border-slate-100 bg-slate-50/60">{footer}</div>}
      </div>
    </div>
  )
}
