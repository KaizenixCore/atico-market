import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react'
import { deleteBlogPost, permanentlyDeleteBlogPost } from '@/lib/medusa-client'
import type { AdminBlogPost } from '@/types/blog'

interface BlogDeleteModalProps {
  post: AdminBlogPost
  onClose: () => void
  onDone: (result: { ok: boolean; error?: string }) => void
  /**
   * G48-4 — `permanent` switches the modal to the irreversible purge
   * (DELETE .../permanent, server refuses live rows). Default = soft delete.
   */
  permanent?: boolean
}

/**
 * G48 — post delete confirmation. Same contract as the Pages bulk-delete modal
 * (portal, body scroll-lock, typed confirm) but for ONE post so the list can
 * offer «حذف با تأیید» for both the soft delete (active tab) and the permanent
 * purge (trash tab).
 */
export function BlogDeleteModal({ post, onClose, onDone, permanent = false }: BlogDeleteModalProps) {
  const [confirmText, setConfirmText] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const confirmReady = confirmText.trim() === 'حذف'

  const handleDelete = async () => {
    if (running || !confirmReady) return
    setRunning(true)
    setError(null)
    try {
      if (permanent) {
        await permanentlyDeleteBlogPost(post.id)
      } else {
        await deleteBlogPost(post.id)
      }
      setRunning(false)
      onDone({ ok: true })
    } catch (err) {
      const message = err instanceof Error ? err.message : permanent ? 'خطا در حذف دائمی' : 'خطا در حذف پست'
      setError(message)
      setRunning(false)
      onDone({ ok: false, error: message })
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      dir="rtl"
    >
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={() => {
          if (!running) onClose()
        }}
      />
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">
                {permanent ? 'حذف دائمی پست' : 'حذف پست'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {permanent
                  ? 'این عمل بازگشت‌پذیر نیست و فایل به‌صورت نهایی پاک می‌شود.'
                  : 'این عمل پست را از پنل و سایت حذف می‌کند (حذف نرم؛ قابل بازیابی از تب «حذف‌شده‌ها»).'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (!running) onClose()
            }}
            aria-label="بستن"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3">
            <p className="text-sm font-medium text-slate-800 truncate">{post.title}</p>
            <p className="text-xs text-slate-400 font-mono dir-ltr text-left truncate">/{post.slug}</p>
          </div>

          <div>
            <label htmlFor="blog-delete-confirm" className="text-sm font-medium text-slate-700">
              برای تأیید، کلمهٔ <span className="font-bold text-rose-600">حذف</span> را بنویسید
            </label>
            <input
              id="blog-delete-confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={running}
              className="mt-2 w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 border-slate-200 focus:outline-none focus:ring-2 focus:border-rose-400 focus:ring-rose-500/20"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-slate-100 bg-slate-50/60">
          <button
            onClick={onClose}
            disabled={running}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50"
          >
            انصراف
          </button>
          <button
            onClick={handleDelete}
            disabled={running || !confirmReady}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-xl transition-colors disabled:opacity-50 ${
              permanent ? 'bg-rose-700 hover:bg-rose-800' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            {permanent ? 'حذف دائمی' : 'حذف پست'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
