"use client"

import { useEffect, useRef, useState } from "react"
import { Heart, ArrowLeftRight, ShoppingCart, AlertCircle } from "lucide-react"

type ButtonState = "idle" | "loading" | "success" | "error"
type Props = {
  show: boolean
  disabled: boolean
  buttonState: ButtonState
  atcLabelOpen: boolean
  onClick: () => void
  label: string
  favorited: boolean
  onFavorite: () => void
  compared: boolean
  onCompare: () => void
}

const ENTER = "cubic-bezier(0.34, 1.2, 0.42, 1)"
const EXIT = "cubic-bezier(0.4, 0, 1, 1)"

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white" aria-hidden="true">
      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
    </svg>
  )
}

function Spinner() {
  return (
    <svg className="h-6 w-6 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

function ErrorIcon() {
  return <AlertCircle className="h-6 w-6 text-white" aria-hidden="true" />
}

export default function MobileAddToCartDock({
  show,
  disabled,
  buttonState,
  atcLabelOpen,
  onClick,
  label,
  favorited,
  onFavorite,
  compared,
  onCompare,
}: Props) {
  const [entered, setEntered] = useState(false)
  const [buttonsEntered, setButtonsEntered] = useState(false)
  const enterT = useRef<ReturnType<typeof setTimeout> | null>(null)
  const exitT = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (show) {
      if (exitT.current) { clearTimeout(exitT.current); exitT.current = null }
      setEntered(true)
      enterT.current = setTimeout(() => setButtonsEntered(true), 50)
    } else {
      setButtonsEntered(false)
      exitT.current = setTimeout(() => setEntered(false), 160)
    }
    return () => { if (enterT.current) clearTimeout(enterT.current); if (exitT.current) clearTimeout(exitT.current) }
  }, [show])

  const [labelExpanded, setLabelExpanded] = useState([false, false, false])
  const [hasAutoShown, setHasAutoShown] = useState(false)
  const labelTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => labelTimers.current.forEach(clearTimeout), [])
  useEffect(() => {
    if (show && !hasAutoShown) {
      setHasAutoShown(true)
      labelTimers.current.push(setTimeout(() => setLabelExpanded((p) => [true, p[1], p[2]]), 0))
      labelTimers.current.push(setTimeout(() => setLabelExpanded((p) => [p[0], true, p[2]]), 55))
      labelTimers.current.push(setTimeout(() => setLabelExpanded((p) => [p[0], p[1], true]), 110))
      labelTimers.current.push(setTimeout(() => setLabelExpanded([false, false, false]), 1500))
    }
  }, [show, hasAutoShown])
  const expand = (i: number) => setLabelExpanded((p) => p.map((v, idx) => (idx === i ? true : v)))
  const collapse = (i: number) => setLabelExpanded((p) => p.map((v, idx) => (idx === i ? false : v)))
  const labelOpen = (i: number) => (i === 2 ? atcLabelOpen || labelExpanded[2] : labelExpanded[i])

  const [heartKey, setHeartKey] = useState(0)
  const handleFavorite = () => { if (!favorited) setHeartKey((k) => k + 1); onFavorite() }

  const atcLabel = buttonState === "success" ? "اضافه ✓" : buttonState === "error" ? "خطا" : label

  const [willChange, setWillChange] = useState(false)
  useEffect(() => {
    if (entered) {
      setWillChange(true)
      const t = setTimeout(() => setWillChange(false), 320)
      return () => clearTimeout(t)
    } else {
      setWillChange(false)
    }
  }, [entered])

  const actions = [
    { key: "wishlist", i: 0, aria: "علاقه‌مندی‌ها", label: "علاقه‌مندی‌ها",
      labelBg: "bg-slate-900/92 text-white",
      icon: <Heart key={heartKey} className={["h-5 w-5 stroke-[1.75]", favorited ? "fill-rose-500 text-rose-500" : "text-slate-600"].join(" ")} />,
      active: favorited, activeBg: "bg-rose-50", onClick: handleFavorite },
    { key: "compare", i: 1, aria: "مقایسه", label: "مقایسه",
      labelBg: "bg-slate-900/92 text-white",
      icon: <ArrowLeftRight className={["h-5 w-5 stroke-[1.75]", compared ? "text-indigo-600" : "text-slate-600"].join(" ")} />,
      active: compared, activeBg: "bg-indigo-50", onClick: onCompare },
    { key: "atc", i: 2, aria: atcLabel, label: atcLabel, labelBg: "bg-white text-slate-900",
      onClick, disabled: disabled || buttonState === "loading", isATC: true },
  ]

  const isSuccess = buttonState === "success"
  const isError = buttonState === "error"
  const isLoading = buttonState === "loading"

  return (
    <div
      className={[
        "atc-dock",
        "fixed z-[20] top-[46svh] -translate-y-1/2 lg:hidden pointer-events-none",
        "transition-[transform,opacity] motion-reduce:transition-none",
        entered ? "translate-x-0 opacity-100 scale-100" : "translate-x-[32px] opacity-0 scale-[0.94]",
      ].join(" ")}
      style={{
        transitionTimingFunction: entered ? ENTER : EXIT,
        transitionDuration: entered ? "300ms" : "160ms",
        willChange: willChange ? "transform" : "auto",
        right: 0,
      }}
      dir="ltr"
    >
      <div
        className={[
          "flex flex-col items-center gap-2.5",
          "rounded-l-2xl rounded-r-none",
          "border border-black/[0.05] border-r-0",
          "bg-white/85 backdrop-blur-xl",
          "shadow-[0_8px_28px_-6px_rgba(15,23,42,0.22)]",
          "px-1.5 py-2",
        ].join(" ")}
      >
        {actions.map((a) => (
          <div key={a.key}>
            {a.i === 1 && <div className="my-0.5 h-px w-[60%] self-center bg-slate-200/70" />}
            {a.i === 2 && <div className="h-1.5" />}
            <div className="relative flex items-center">
              <button
                type="button"
                onClick={a.onClick}
                disabled={"disabled" in a ? a.disabled : false}
                aria-label={a.aria}
                onMouseEnter={() => expand(a.i)} onMouseLeave={() => collapse(a.i)}
                onFocus={() => expand(a.i)} onBlur={() => collapse(a.i)}
                onTouchStart={() => expand(a.i)} onTouchEnd={() => collapse(a.i)}
                className={[
                  "relative flex h-11 w-11 items-center justify-center rounded-xl pointer-events-auto",
                  "transition-[transform,opacity] duration-200 motion-reduce:transition-none",
                  buttonsEntered
                    ? "translate-y-0 opacity-100 scale-100"
                    : "translate-y-2 opacity-0 scale-[0.85]",
                  "active:scale-[0.92] active:duration-80",
                ].join(" ")}
                style={{ transitionTimingFunction: entered ? ENTER : EXIT,
                  transitionDelay: entered ? `${a.i * 50}ms` : "0ms", transitionDuration: entered ? "200ms" : "160ms" }}
              >
                <span
                  className={[
                    "relative flex items-center justify-center rounded-xl transition-colors duration-200",
                    a.isATC
                      ? (isSuccess ? "h-11 w-11 bg-emerald-500" : isError ? "h-11 w-11 bg-rose-500" : "h-11 w-11 bg-gradient-to-br from-[#f47b20] to-[#e06b15]")
                      : ("h-10 w-10 " + (a.active ? a.activeBg : "bg-transparent")),
                    a.isATC ? (isSuccess ? "shadow-[0_4px_12px_-2px_rgba(16,185,129,0.5)]" : "shadow-[0_4px_12px_-2px_rgba(249,115,22,0.5)]") : "",
                  ].join(" ")}
                >
                  {a.isATC ? (
                    <span className="relative h-6 w-6">
                      {/* Leaving icon: cart / spinner / error — shrinks + fades 120ms */}
                      <span
                        className="absolute inset-0 flex items-center justify-center text-white transition-[transform,opacity]"
                        style={{
                          transitionDuration: isSuccess ? "120ms" : "200ms",
                          transitionTimingFunction: "ease-in",
                          opacity: isSuccess ? 0 : 1,
                          transform: isSuccess ? "scale(0.5)" : "scale(1)",
                        }}
                      >
                        {isLoading ? <Spinner /> : isError ? <ErrorIcon /> : <ShoppingCart className="h-6 w-6" />}
                      </span>
                      {/* Entering check — pops in 180ms after 60ms delay */}
                      <span
                        className="absolute inset-0 flex items-center justify-center text-white transition-[transform,opacity]"
                        style={{
                          transitionDuration: "180ms",
                          transitionDelay: "60ms",
                          transitionTimingFunction: "cubic-bezier(0.34, 1.4, 0.5, 1)",
                          opacity: isSuccess ? 1 : 0,
                          transform: isSuccess ? "scale(1)" : "scale(0.4)",
                        }}
                      >
                        <CheckIcon />
                      </span>
                    </span>
                  ) : (
                    <span className={[
                      "flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-160",
                      a.active ? a.activeBg : "bg-transparent"].join(" ")}
                    >
                      {a.icon}
                    </span>
                  )}
                </span>
              </button>
              <span className="absolute right-full mr-2 overflow-hidden whitespace-nowrap">
                <span className={[
                  "inline-block rounded-full px-2.5 py-1 text-[11px] font-medium shadow-sm",
                  "transition-[max-width,opacity] motion-reduce:transition-none", a.labelBg,
                  labelOpen(a.i) ? "max-w-[160px] opacity-100" : "max-w-0 opacity-0"].join(" ")}
                  style={{ transitionTimingFunction: labelOpen(a.i) ? "cubic-bezier(0.22, 1, 0.36, 1)" : "ease-in",
                    transitionDuration: labelOpen(a.i) ? "200ms" : "140ms" }}
                >
                  {a.label}
                </span>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
