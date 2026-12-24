import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * G28 — Collapsible card/row primitives for the "Header & Footer" admin tab.
 *
 * Design rules (enforced here so every card behaves identically):
 *   • Collapsing uses the CSS `hidden` attribute — content is NEVER unmounted.
 *     Unmounted inputs lose their values; the whole point of keeping the
 *     admin form state intact across collapse/expand requires staying mounted.
 *   • The entire card header is a real <button type="button"> (no nested
 *     interactive elements), with aria-expanded / aria-controls / id wiring.
 *   • The chevron rotates 180° when open (transition-transform).
 *   • Per-card open/closed state persists in localStorage under
 *     `atico:hf-collapse:v1` (JSON map keyed by `collapseId`).
 *   • "Expand all / Collapse all" forces every card; an explicit single-card
 *     toggle clears the forced override.
 */

const STORAGE_KEY = 'atico:hf-collapse:v1';

type CollapseMap = Record<string, boolean>;

interface CollapseContextValue {
  /** Persisted per-id state (explicit user toggles AND expand/collapse-all). */
  state: CollapseMap;
  /** Force override from "Expand all / Collapse all"; null = no override. */
  forced: boolean | null;
  /** Toggle a single id (clears the forced override). */
  set: (id: string, open: boolean) => void;
  /** Expand/collapse every registered card. */
  setAll: (open: boolean) => void;
  /** Register a mounted collapse id so setAll can reach it. */
  register: (id: string) => void;
}

const CollapseContext = createContext<CollapseContextValue | null>(null);

/** Public hook for the page-level "Expand all / Collapse all" controls. */
export function useCollapse(): CollapseContextValue {
  const ctx = useContext(CollapseContext);
  if (!ctx) throw new Error('useCollapse must be used inside <CollapsibleProvider>');
  return ctx;
}

function readStoredState(): CollapseMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as CollapseMap) : {};
  } catch {
    return {}; // storage unavailable (private mode) — collapse still works for the session
  }
}

export function CollapsibleProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CollapseMap>(readStoredState);
  const [forced, setForced] = useState<boolean | null>(null);
  const idsRef = useRef(new Set<string>());

  const register = useCallback((id: string) => {
    idsRef.current.add(id);
  }, []);

  const set = useCallback((id: string, open: boolean) => {
    setForced(null);
    setState((prev) => {
      const next: CollapseMap = { ...prev, [id]: open };
      idsRef.current.add(id);
      return next;
    });
  }, []);

  const setAll = useCallback((open: boolean) => {
    setForced(open);
    setState((prev) => {
      const next: CollapseMap = { ...prev };
      for (const id of idsRef.current) next[id] = open;
      return next;
    });
  }, []);

  const value = useMemo(() => ({ state, forced, set, setAll, register }), [state, forced, set, setAll, register]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore storage errors — session-only collapse is acceptable */
    }
  }, [state]);

  return <CollapseContext.Provider value={value}>{children}</CollapseContext.Provider>;
}

/**
 * Resolve the effective open state for a collapse id and return a stable
 * toggle. Used both by CollapsibleCard/CollapsibleRow and by item-level
 * collapse in the page (trust badge rows) so the rules stay identical.
 */
export function useCollapsed(collapseId: string, defaultOpen = true): { open: boolean; toggle: () => void } {
  const { state, forced, set } = useCollapse();
  const open = forced ?? state[collapseId] ?? defaultOpen;
  const toggle = useCallback(() => set(collapseId, !open), [set, collapseId, open]);
  return { open, toggle };
}

interface CollapsibleCardProps {
  /** Stable, unique id — also the localStorage key for this card. */
  collapseId: string;
  title?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Default open state when the id has no persisted value yet. */
  defaultOpen?: boolean;
}

export function CollapsibleCard({ collapseId, title, icon, children, className, defaultOpen = true }: CollapsibleCardProps) {
  const { open, toggle } = useCollapsed(collapseId, defaultOpen);
  const { register } = useCollapse();
  const bodyId = useId();

  useEffect(() => { register(collapseId); }, [collapseId, register]);

  return (
    <div className={cn('bg-white rounded-2xl card-shadow overflow-hidden border border-slate-100', className)}>
      {title && (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex w-full items-center justify-between gap-2.5 px-5 py-4 border-b border-slate-100 text-right transition-colors hover:bg-slate-50/60"
        >
          <span className="flex items-center gap-2.5">
            {icon && <span className="text-indigo-600 flex-shrink-0">{icon}</span>}
            <h3 className="text-base font-semibold text-slate-800">{title}</h3>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('w-4 h-4 flex-shrink-0 text-slate-400 transition-transform duration-200', open ? 'rotate-180' : '')}
          />
        </button>
      )}
      {/* `hidden` فقط پنهان می‌کند و unmount نمی‌شود؛ state فرم هنگام بستن کارت حفظ می‌شود */}
      <div id={bodyId} role="region" aria-label={title} hidden={!open} className="p-5">
        {children}
      </div>
    </div>
  );
}

interface CollapsibleRowProps {
  /** Stable, unique id — also the localStorage key for this row. */
  collapseId: string;
  defaultOpen?: boolean;
  /** Compact summary shown in the row header (never unmounted). */
  summary: React.ReactNode;
  /** Body hidden while collapsed (never unmounted). */
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** Item-level collapsible container (trust badge rows): same no-unmount rules as cards. */
export function CollapsibleRow({ collapseId, defaultOpen = true, summary, children, className, bodyClassName }: CollapsibleRowProps) {
  const { open, toggle } = useCollapsed(collapseId, defaultOpen);
  const { register } = useCollapse();
  const bodyId = useId();

  useEffect(() => { register(collapseId); }, [collapseId, register]);

  return (
    <div className={cn('rounded-xl border border-slate-200', className)}>
      <div className="flex items-center gap-2 p-3">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          title={open ? 'بستن جزئیات' : 'بازکردن جزئیات'}
          aria-label={open ? 'بستن جزئیات' : 'بازکردن جزئیات'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <ChevronDown
            aria-hidden="true"
            className={cn('w-4 h-4 transition-transform duration-200', open ? 'rotate-180' : '')}
          />
        </button>
        <div className="min-w-0 flex-1">{summary}</div>
      </div>
      <div id={bodyId} role="region" hidden={!open} className={cn(bodyClassName)}>
        {children}
      </div>
    </div>
  );
}