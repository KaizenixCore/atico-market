"use client"

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"

export type ToastVariant = "success" | "error" | "warning" | "info"

export type ToastAction = {
  label: string
  href: string
}

export type Toast = {
  id: string
  variant: ToastVariant
  title: string
  body?: string
  action?: ToastAction
  duration?: number
}

type ToastContextValue = {
  toast: (data: Omit<Toast, "id">) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider")
  }
  return ctx
}

let toastCounter = 0
function nextId(): string {
  toastCounter += 1
  return `t-${toastCounter}-${Date.now()}`
}

const VARIANT_CHIP: Record<ToastVariant, string> = {
  success: "bg-emerald-500 text-white",
  error: "bg-rose-500 text-white",
  warning: "bg-amber-500 text-white",
  info: "bg-sky-500 text-white",
}

const VARIANT_ICON: Record<ToastVariant, string> = {
  success: "\u2713",
  error: "\u2715",
  warning: "\u26A0",
  info: "\u2139",
}

const VARIANT_BAR: Record<ToastVariant, string> = {
  success: "border-s-[3px] border-emerald-500",
  error: "border-s-[3px] border-rose-500",
  warning: "border-s-[3px] border-amber-500",
  info: "border-s-[3px] border-sky-500",
}

const MAX_VISIBLE = 3

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const remove = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback((data: Omit<Toast, "id">) => {
    const id = nextId()
    setToasts((prev) => [...prev, { ...data, id }])
  }, [])

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <ToastContainer toasts={toasts} remove={remove} />
    </ToastContext.Provider>
  )
}

function ToastContainer({
  toasts,
  remove,
}: {
  toasts: Toast[]
  remove: (id: string) => void
}) {
  const visible = toasts.slice(0, MAX_VISIBLE)

  return (
    <div
      role="region"
      aria-live="polite"
      aria-atomic="false"
      dir="rtl"
      className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:top-auto lg:items-end lg:pe-4 lg:ps-0"
    >
      {visible.map((t, i) => (
        <ToastItem
          key={t.id}
          data={t}
          index={i}
          onDismiss={() => remove(t.id)}
        />
      ))}
    </div>
  )
}

function ToastItem({
  data,
  index,
  onDismiss,
}: {
  data: Toast
  index: number
  onDismiss: () => void
}) {
  const [exiting, setExiting] = useState(false)
  const [paused, setPaused] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const duration = data.duration ?? 3200

  const startTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }
    timerRef.current = setTimeout(() => {
      setExiting(true)
      setTimeout(onDismiss, 160)
    }, duration)
  }, [duration, onDismiss])

  useEffect(() => {
    startTimer()
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [startTimer])

  const handlePause = () => setPaused(true)
  const handleResume = () => {
    setPaused(false)
    startTimer()
  }

  const stacked = index > 0

  return (
    <div
      role={data.variant === "error" ? "alert" : "status"}
      aria-live={data.variant === "error" ? "assertive" : "polite"}
      className={[
        "pointer-events-auto w-[calc(100vw-2rem)] max-w-[380px] overflow-hidden",
        "rounded-2xl bg-white/95 backdrop-blur-xl shadow-[0_8px_30px_rgba(0,0,0,0.12)]",
        VARIANT_BAR[data.variant],
        "transition-[transform,opacity] duration-200 motion-reduce:transition-none",
        exiting
          ? "opacity-0 translate-y-[-8px] scale-[0.96]"
          : stacked
          ? "opacity-90 scale-[0.96] translate-y-2"
          : "animate-[toastEnter_260ms_cubic-bezier(0.22,1,0.36,1)_forwards]",
      ].join(" ")}
      style={
        stacked
          ? {
              transform: `scale(${0.96 - index * 0.02}) translateY(${index * 8}px)`,
              zIndex: 10 - index,
            }
          : undefined
      }
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      onFocus={handlePause}
      onBlur={handleResume}
    >
      <div className="flex items-start gap-2.5 px-3.5 py-3">
        <span
          className={[
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-black",
            VARIANT_CHIP[data.variant],
          ].join(" ")}
        >
          {VARIANT_ICON[data.variant]}
        </span>

        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[13px] leading-5 text-slate-900">
            {data.title}
          </p>
          {data.body && (
            <p className="mt-0.5 text-[11.5px] leading-snug text-ui-fg-subtle line-clamp-2">
              {data.body}
            </p>
          )}
          {data.action && (
            <a
              href={data.action.href}
              className="mt-1.5 inline-block text-[12px] font-semibold text-orange-600 underline-offset-2 hover:underline"
            >
              {data.action.label}
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setExiting(true)
            setTimeout(onDismiss, 160)
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
          aria-label="\u0628\u0633\u062a\u0646"
        >
          <span className="text-sm leading-none">\u2715</span>
        </button>
      </div>

      <div className="h-0.5 w-full bg-slate-100">
        <div
          className="h-full opacity-40 motion-reduce:transition-none"
          style={
            {
              animation: `toastProgress ${duration}ms linear forwards`,
              animationPlayState: paused ? "paused" : "running",
              color:
                data.variant === "success"
                  ? "#10b981"
                  : data.variant === "error"
                  ? "#f43f5e"
                  : data.variant === "warning"
                  ? "#f59e0b"
                  : "#0ea5e9",
            } as React.CSSProperties
          }
        />
      </div>
    </div>
  )
}
