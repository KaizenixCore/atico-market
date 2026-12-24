import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Popover — a shared absolutely-positioned overlay rendered in a portal to
 * document.body.
 *
 * Guarantees that NO popup/dropdown/calendar ever inflates page height: the
 * overlay is `position: fixed` and lives outside the document flow (it is
 * mounted into document.body via createPortal), so opening or closing it can
 * never change document.body.scrollHeight.
 *
 * Behaviours:
 *  - RTL-correct: by default the popover's right edge aligns to the anchor's
 *    right edge (Flip horizontally when constrained is not needed since it
 *    is anchored to the right; see `preferLeft` for LTR callers).
 *  - Flipped upward when there is not enough vertical space below the anchor.
 *  - Repositioned on ancestor/document scroll and window resize, with the
 *    scroll listener using capture + passive and requestAnimationFrame
 *    throttling.
 *  - Closed on outside pointerdown (the opening click is excluded because it
 *    originates inside the anchor).
 *  - All listeners are removed and any pending animation frame is cancelled
 *    on close/unmount.
 */
interface PopoverProps {
  /** Ref to the trigger/anchor element that positions the popover. */
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  /** Vertical gap in px between the anchor and the popover. Default 6. */
  gap?: number;
  /** Align the left edge to the anchor's left (LTR popovers). Default RTL right-align. */
  preferLeft?: boolean;
  /** z-index for the popover. Default 70 (above the z-50 brand modal, below any z-80+). */
  zIndex?: number;
  /** Semantics for a11y (e.g. "dialog"). */
  role?: string;
  /** Accessible Persian label for the dialog. */
  label?: string;
  children: ReactNode;
}

type Position = { top: number; right: number } | { top: number; left: number } | null;

export function Popover({
  anchorRef,
  open,
  onClose,
  gap = 6,
  preferLeft = false,
  zIndex = 70,
  role = "dialog",
  label = "پاپ‌آپ",
  children,
}: PopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position>(null);
  const [flippedUp, setFlippedUp] = useState(false);
  const rafRef = useRef<number | null>(null);

  const measure = () => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const pop = popoverRef.current;
    const popHeight = pop ? pop.offsetHeight : 240;
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;

    // Prefer opening below the anchor; flip upward when there is not enough space.
    const spaceBelow = viewportH - rect.bottom - gap;
    const flip = spaceBelow < popHeight && rect.top > popHeight;
    const top = flip ? Math.max(8, Math.min(rect.top - gap - popHeight, viewportH - popHeight - 8)) : rect.bottom + gap;

    // Horizontal alignment. RTL (default) aligns right edges; preferLeft aligns left edges.
    let right: number | undefined;
    let left: number | undefined;
    if (preferLeft) {
      const leftEdge = Math.max(8, Math.min(rect.left, viewportW - 8));
      left = leftEdge;
      right = undefined;
    } else {
      const rightEdge = Math.max(8, Math.min(viewportW - rect.right, viewportW - 8));
      right = rightEdge;
      left = undefined;
    }

    setFlippedUp(flip);
    if (left !== undefined) setPosition({ top, left });
    else setPosition({ top, right: right! });
  };

  useLayoutEffect(() => {
    if (!open) return;
    // Initial measurement before paint so there is no flash at the wrong spot.
    measure();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleScroll = () => {
      // Throttle repeated scroll events with a single rAF; cancel any pending frame.
      if (rafRef.current != null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        measure();
      });
    };
    const handleResize = () => {
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        measure();
      });
    };
    const handleOutsidePointerDown = (event: PointerEvent) => {
      // Ignore the click that opened the popover (it originates inside the anchor),
      // and any interaction inside the popover itself.
      const target = event.target as Node;
      if (popoverRef.current && popoverRef.current.contains(target)) return;
      if (anchorRef.current && anchorRef.current.contains(target)) return;
      onClose();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    // Capture-phase scroll catches scrolls on any ancestor; passive avoids blocking scroll.
    document.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    window.addEventListener("resize", handleResize);
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("scroll", handleScroll, { capture: true } as EventListenerOptions);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      document.removeEventListener("keydown", handleEscape);
      if (rafRef.current != null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onClose]);

  if (!open || !position) return null;

  const style: React.CSSProperties = {
    position: "fixed",
    zIndex,
    ...("left" in position ? { left: position.left, top: position.top } : { right: position.right, top: position.top }),
  };

  return createPortal(
    <div
      ref={popoverRef}
      style={style}
      role={role}
      aria-label={label}
      dir="rtl"
      data-flipped-up={flippedUp ? "true" : "false"}
      className="rounded-xl border border-slate-200 bg-white shadow-lg"
    >
      {children}
    </div>,
    document.body
  );
}