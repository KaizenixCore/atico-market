import React from 'react';
import { cn } from '@/lib/utils';
import type { AutoBadgeResult } from '@/lib/badge';

export interface ProductRibbonProps {
  /**
   * The badge to render. When null, nothing is rendered (no ribbon).
   * Accepts either an AutoBadgeResult (from computeAutoBadge) or a manual
   * badge shape { key, label, color }.
   */
  badge: AutoBadgeResult | { key: string; label: string; color: string } | null;
  className?: string;
}

const PRESET_KEYS = ['sale', 'new', 'bestseller', 'trending'];

/**
 * Darken a "#rrggbb" hex color by the given percentage (0–100).
 * Falls back to the original color on any parse failure so the badge
 * never loses its background.
 */
function darken(hex: string, percent: number): string {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex);
  if (!match) return hex;
  const num = parseInt(match[1], 16);
  const factor = 1 - percent / 100;
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((num & 0xff) * factor)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/** Tiny inline icon shown before the label — no icon library, no bundle cost. */
function BadgeIcon({ key }: { key: string }) {
  if (key === 'sale') return <span className="product-badge__icon">٪</span>;
  if (key === 'new') return <span className="product-badge__dot" />;
  if (key === 'bestseller') return <span className="product-badge__icon">★</span>;
  if (key === 'trending') return <span className="product-badge__icon">↗</span>;
  return null;
}

/**
 * Product Ribbon — a premium badge pinned to the top-RIGHT corner of the
 * product image (RTL-friendly). Reusable by the storefront later.
 *
 * Visual (Phase B): asymmetric radius, soft 135° gradient (main → ~15%
 * darker), two-layer shadow, subtle glass edge, fade-in entry animation,
 * tiny inline icon, and compact truncation for long custom labels.
 * For "custom" keys the gradient is derived from the user's color inline;
 * for known keys the preset gradient class is used.
 */
export function ProductRibbon({ badge, className }: ProductRibbonProps) {
  if (!badge) return null;

  const isPreset = PRESET_KEYS.includes(badge.key);

  return (
    <span
      className={cn(
        'product-badge',
        isPreset && `product-badge--${badge.key}`,
        className
      )}
      style={
        !isPreset
          ? {
              background: `linear-gradient(135deg, ${badge.color}, ${darken(badge.color, 15)})`,
            }
          : undefined
      }
    >
      <BadgeIcon key={badge.key} />
      <span className="product-badge__label">{badge.label}</span>
    </span>
  );
}