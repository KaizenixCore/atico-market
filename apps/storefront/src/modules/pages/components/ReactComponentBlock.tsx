"use client"

import * as React from "react"
import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import Link from "next/link"
import Image from "next/image"
import { clsx } from "clsx"
import { REACT_COMPONENT_SCOPE } from "@atico/content-core"

/**
 * Gate 3A / G3 — runtime for a `react_component` block.
 *
 * The block's `compiled_js` (produced ONCE by the backend at save time —
 * never compiled in the browser) is turned into a REAL React component inside
 * the storefront's own React tree:
 *
 *   var module = { exports: {} };
 *   <compiled_js>                                  ← esbuild CJS output
 *   return module.exports && (module.exports.default || module.exports);
 *
 * Security model (non-negotiable, mirrors the backend contract):
 *   - the ONLY identifiers visible to the user code are the ones in
 *     REACT_COMPONENT_SCOPE (single source of truth, shared with the backend's
 *     import allowlist — drift between "what the compiler allows" and "what the
 *     renderer injects" is impossible by construction);
 *   - bundled packages (e.g. `lucide-react`) are inlined into `compiled_js` at
 *     SAVE time and reach React through the tiny `require` shim below, which
 *     serves the site's own React instance (single React, verified by
 *     `npm ls react`) and refuses every other module id;
 *   - `window` / `document` / `fetch` are NOT injected but remain reachable as
 *     globals (the code runs on the visitor's browser, as requested);
 *   - errors anywhere (evaluation, render) are contained by BlockErrorBoundary
 *     — ONE broken block can NEVER white-screen the page;
 *   - there is NO iframe, NO sandbox, NO browser-side compilation here.
 *
 * SSR: this is a "use client" component, so Next renders it on the server too —
 * the block's meaningful HTML is present in the first response (curl sees it).
 *
 * The block's own Tailwind CSS ("compiled_css") is injected ONCE per unique
 * hash by PageBlockRenderer (the page-level server component), so N identical
 * blocks produce exactly ONE <style>.
 */

type BlockProps = {
  countryCode: string
  blockId: string
  /**
   * G36-E — PRODUCT sections only: the safe read-only product data
   * (title/specifications/highlights/features — no price/inventory/PII) that
   * section-scope code may use to rebuild the specs grid, badges, etc.
   * Page blocks never receive it (undefined). The renderer just forwards this
   * object; SsrProbe/BlockErrorBoundary below are NOT touched.
   */
  product?: Record<string, unknown>
}

/** Name → value for every allowed scope identifier. */
const SCOPE_VALUES: Record<string, unknown> = {
  React,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  Link,
  Image,
  clsx,
}

/** Stripes a React.ElementType out of the compiled CJS string (or undefined). */
function buildComponent(compiledJs: string): React.ComponentType<BlockProps> | undefined {
  if (!compiledJs || !/module\.exports/.test(compiledJs)) return undefined

  try {
    const names: string[] = []
    const values: unknown[] = []
    for (const name of REACT_COMPONENT_SCOPE) {
      names.push(name)
      values.push(SCOPE_VALUES[name])
    }
    // Fail-safe: the backend allowlist and this map must agree exactly — if a
    // name is missing here, building is refused rather than silently undefined.
    if (values.some((v) => v === undefined)) return undefined

    // Bundled code (e.g. lucide-react) keeps React EXTERNAL, so it calls
    // `require("react")` at load time. This shim answers those calls with the
    // STOREFRONT'S OWN React instance (a scope argument) — never a bundled copy,
    // which is what would cause "Invalid hook call" from two React copies.
    // Anything else is refused loudly; the block's error boundary contains it.
    const requireShim =
      "var require=function(id){if(id==='react')return React;" +
      "throw new Error('import «'+id+'» در زمان اجرا مجاز نیست');};"

    const body =
      "var module={exports:{}},exports=module.exports;\n" +
      requireShim +
      "\n" +
      compiledJs +
      "\n;return module.exports&&(module.exports.default||module.exports);"

    const factory = new Function(...names, body) as (...args: unknown[]) => unknown
    const Component = factory(...values)
    return typeof Component === "function"
      ? (Component as React.ComponentType<BlockProps>)
      : undefined
  } catch {
    return undefined
  }
}

/** Simple inline-styled failure box — must render even if Tailwind classes are not present. */
function ErrorBox({ blockId }: { blockId: string }) {
  const style: React.CSSProperties = {
    border: "1px solid #fecaca",
    backgroundColor: "#fff1f2",
    color: "#9f1239",
    borderRadius: 16,
    padding: "16px 20px",
    fontSize: 14,
    lineHeight: 1.9,
  }
  return (
    <div role="alert" data-block-role="react_component_error" data-block-id={blockId} style={style} dir="rtl">
      <p style={{ fontWeight: 700 }}>خطای اجرای کامپوننت</p>
      <p>این بلاک نتوانست رندر شود — بقیهٔ صفحه سالم است. کد را در پنل مدیریت بازبینی کنید.</p>
    </div>
  )
}

/**
 * Class-based React error boundary — catches render-phase throws from the
 * block component ONLY (never the page). `getDerivedStateFromError` works in
 * React 18 streaming SSR as well, so a crash during the server pass degrades to
 * the same box instead of taking the page down.
 */
class BlockErrorBoundary extends React.Component<{ blockId: string; children?: React.ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return <ErrorBox blockId={this.props.blockId} />
    }
    return this.props.children
  }
}

/**
 * Server-side safety probe.
 *
 * React 18 does NOT run error boundaries during server rendering (documented
 * behaviour — verified empirically), so a block that throws when React CALLS it
 * would otherwise fail the WHOLE page's SSR. To keep both "meaningful SSR" and
 * "one bad block never takes the page down", the server renders each block's
 * component ONCE inside its own isolated `renderToStaticMarkup` (nested renders
 * are legal in React 18). Safe → the live tree renders it (SSR content is real);
 * unsafe → the live tree renders the ErrorBox instead. On the client this probe
 * is skipped (`typeof window !== "undefined"` → true), where the class boundary
 * below contains runtime throws, and hydration stays consistent because both
 * sides produce the SAME markup in every outcome.
 *
 * The `require("react-dom/server")` here is guarded so it is only ever EXECUTED
 * on the Node server; in the browser bundle webpack resolves it to the
 * non-executable react-dom/server stub (never called), so no visitor pays for it.
 */
function SsrProbe(element: React.ReactElement): boolean {
  if (typeof window !== "undefined") return true
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { renderToStaticMarkup } = require("react-dom/server") as typeof import("react-dom/server")
    const html = renderToStaticMarkup(element)
    return typeof html === "string"
  } catch {
    return false
  }
}

/**
 * Public renderer — evaluated once per block (useMemo), then rendered with
 * React.createElement inside the error boundary.
 */
export function ReactComponentBlock({
  compiledJs,
  blockId,
  countryCode,
  product,
}: {
  compiledJs: string
  blockId: string
  countryCode: string
  /** G36-E — safe product data; forwarded verbatim (see BlockProps). */
  product?: Record<string, unknown>
}) {
  const Component = useMemo(() => buildComponent(compiledJs), [compiledJs])
  if (!Component) {
    return (
      <div data-block="react_component" data-block-id={blockId}>
        <ErrorBox blockId={blockId} />
      </div>
    )
  }

  // Element creation itself NEVER runs the component body (safe); the probe
  // runs it inside an isolated server render to decide safe/fallback.
  const element = React.createElement(Component, {
    countryCode,
    blockId,
    ...(product ? { product } : {}),
  })
  const serverSafe = useMemo(() => SsrProbe(element), [element])

  return (
    <div data-block="react_component" data-block-id={blockId}>
      {serverSafe ? (
        <BlockErrorBoundary blockId={blockId}>{element}</BlockErrorBoundary>
      ) : (
        <ErrorBox blockId={blockId} />
      )}
    </div>
  )
}