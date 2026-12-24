/*
 * Shared toast system for the admin app.
 *
 * Extracted from the formerly-duplicated inline pattern used by
 * HomeBuilderPage and AmazingOffersEditor (Round 6 Defect-2). Every editor
 * from now on imports this — nobody re-implements it.
 *
 * Usage:
 *   const { pushToast, toasts } = useToast()
 *   pushToast('پیش‌نویس ذخیره شد', 'success')
 *   pushToast(e?.message || 'خطا', 'error')
 *   ...render <ToastViewport toasts={toasts} /> once at the page root.
 *
 * Same markup / icons / timings as the accepted R6 toast (4500ms, fixed
 * bottom-center, emerald for success / rose for error).
 */
import { useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastType = 'success' | 'error'
export interface Toast {
  message: string
  type: ToastType
  id: number
}

export function useToast(): {
  pushToast: (message: string, type: ToastType) => void
  toasts: Toast[]
} {
  const [toasts, setToasts] = useState<Toast[]>([])

  const pushToast = useCallback((message: string, type: ToastType) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { message, type, id }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4500)
  }, [])

  return { pushToast, toasts }
}

/**
 * G61-S4c-B2e-4a — the toast is now portaled to <body> at z-[10000] so it can NEVER
 * sit below a modal overlay (the old z-[60] was hidden behind the bulk modal's
 * z-[66]/z-[67] backdrop + panel — the owner saw nothing). Top-center, RTL.
 */
export function ToastViewport({ toasts }: { toasts: Toast[] }) {
  if (typeof document === 'undefined') return null
  if (toasts.length === 0) return null
  return createPortal(
    <div
      dir="rtl"
      className="bulk-root pointer-events-none fixed left-1/2 top-4 z-[10000] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={cn(
            'pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ring-1 ring-black/5',
            toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
          )}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>,
    document.body
  )
}