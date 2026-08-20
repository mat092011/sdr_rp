import type { CSSProperties } from 'react';
import type { TenantPlan } from '../types';

/**
 * Single source of truth for the shared design constants that must stay JS
 * objects (dynamic lookup by key). Colour backgrounds/borders are expressed via
 * the semantic CSS variables defined in `index.css`; lighter text shades stay
 * as hex literals (they are tints, not the base token).
 */

// ─── Surface / input class combos (token-backed Tailwind) ────────────────────

/** Glassmorphism card: replaces the duplicated inline CARD_STYLE objects. */
export const cardClass = 'bg-surface-card/60 border border-brand/15 backdrop-blur-card';

/** Dark form input: replaces the duplicated inline INPUT_STYLE objects. */
export const inputClass =
  'bg-surface-input/70 border border-brand/30 text-content-primary rounded-lg px-3 py-2 text-sm ' +
  'placeholder-content-faint focus:outline-hidden focus:ring-2 focus:ring-brand-600';

/**
 * Inline-style equivalents of the card/input combos, for the few form-heavy
 * spots that apply them via `style={}` rather than className. Single source —
 * same values as `cardClass` / `inputClass`.
 */
export const cardStyle: CSSProperties = {
  background: 'rgb(var(--surface-card) / 0.6)',
  border: '1px solid rgb(var(--brand-rgb) / 0.15)',
  backdropFilter: 'blur(var(--blur-card))',
  WebkitBackdropFilter: 'blur(var(--blur-card))',
};

export const inputStyle: CSSProperties = {
  background: 'rgb(var(--surface-input) / 0.7)',
  border: '1px solid rgb(var(--brand-rgb) / 0.3)',
  color: 'rgb(var(--text-primary))',
};

/** Modal/footer button class combos (dark theme). */
export const btnPrimary =
  'flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50';
export const btnSecondary =
  'flex-1 px-4 py-2 text-sm font-medium text-content-muted border border-brand/20 rounded-lg hover:bg-brand/10 transition-colors';

/** Compact (text-xs) inline button combos — ProfilePage edit/save, prompt editors. */
export const btnXsPrimary =
  'px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50';
export const btnXsSecondary =
  'px-3 py-1.5 text-content-muted text-xs font-medium rounded-lg hover:bg-brand/10 transition-colors';

// ─── Brand gradient (the single most duplicated style — 24 files) ────────────

/** Brand CTA gradient. Single source (CSS var `--brand-gradient` in index.css). */
export const BRAND_GRADIENT = 'var(--brand-gradient)';

/** Darker band section background (landing). Token-backed — flips with theme. */
export const DARKER_BG = 'rgb(var(--surface-page-alt))';

/** Gradient CTA button inline style (gradient + signature glow shadow). */
export const gradientBtnStyle: CSSProperties = {
  background: BRAND_GRADIENT,
  boxShadow: '0 4px 16px rgba(0, 51, 230, 0.3)',
};

// ─── Warmth (call simulator: 7/4 threshold) ──────────────────────────────────

/** Warmth bar + text colours (green/yellow/red at 7/4). Distinct from scoreColor (7/5). */
export function warmthColor(score: number): { bar: string; text: string } {
  if (score >= 7) return { bar: '#22c55e', text: 'rgb(var(--ok-text))' };
  if (score >= 4) return { bar: '#eab308', text: 'rgb(var(--warn-text))' };
  return { bar: '#ef4444', text: 'rgb(var(--bad-text))' };
}

// ─── Grades (A–F) ────────────────────────────────────────────────────────────

export interface ToneStyle {
  bg: string;
  text: string;
  border: string;
}

export const GRADE_STYLES: Record<string, ToneStyle> = {
  A: { bg: 'rgb(var(--ok-rgb) / 0.15)', text: 'rgb(var(--ok-text))', border: 'rgb(var(--ok-rgb) / 0.35)' },
  B: { bg: 'rgb(var(--info-rgb) / 0.15)', text: 'rgb(var(--info-text))', border: 'rgb(var(--info-rgb) / 0.35)' },
  C: { bg: 'rgb(var(--warn-rgb) / 0.15)', text: 'rgb(var(--warn-text))', border: 'rgb(var(--warn-rgb) / 0.35)' },
  D: { bg: 'rgb(var(--orange-rgb) / 0.15)', text: 'rgb(var(--orange-text))', border: 'rgb(var(--orange-rgb) / 0.35)' },
  F: { bg: 'rgb(var(--bad-rgb) / 0.15)', text: 'rgb(var(--bad-text))', border: 'rgb(var(--bad-rgb) / 0.35)' },
};

export const GRADE_FALLBACK: ToneStyle = {
  bg: 'rgb(var(--brand-rgb) / 0.1)',
  text: 'rgb(var(--brand-text))',
  border: 'rgb(var(--brand-rgb) / 0.3)',
};

/** Score (0–10) → bar/text colour, shared by PillarBar + warmth indicators. */
export function scoreColor(score: number): string {
  return score >= 7 ? '#4ade80' : score >= 5 ? '#fbbf24' : '#f87171';
}

// ─── Difficulty (1–3) ────────────────────────────────────────────────────────

export interface DifficultyStyle {
  color: string;
  activeColor: string;
  borderActive: string;
  borderInactive: string;
  text: string;
}

export const DIFFICULTY_STYLES: Record<1 | 2 | 3, DifficultyStyle> = {
  1: {
    color: 'rgb(var(--ok-rgb) / 0.12)',
    activeColor: 'rgb(var(--ok-rgb) / 0.25)',
    borderActive: '2px solid rgb(var(--ok-rgb) / 0.6)',
    borderInactive: '2px solid rgb(var(--ok-rgb) / 0.2)',
    text: 'rgb(var(--ok-text))',
  },
  2: {
    color: 'rgb(var(--warn-rgb) / 0.12)',
    activeColor: 'rgb(var(--warn-rgb) / 0.25)',
    borderActive: '2px solid rgb(var(--warn-rgb) / 0.6)',
    borderInactive: '2px solid rgb(var(--warn-rgb) / 0.2)',
    text: 'rgb(var(--warn-text))',
  },
  3: {
    color: 'rgb(var(--bad-rgb) / 0.12)',
    activeColor: 'rgb(var(--bad-rgb) / 0.25)',
    borderActive: '2px solid rgb(var(--bad-rgb) / 0.6)',
    borderInactive: '2px solid rgb(var(--bad-rgb) / 0.2)',
    text: 'rgb(var(--bad-text))',
  },
};

// ─── Signal strength ─────────────────────────────────────────────────────────

export interface StrengthStyle {
  color: string;
  border: string;
  text: string;
  dot: string;
}

export const STRENGTH_STYLES: Record<'strong' | 'medium' | 'weak', StrengthStyle> = {
  strong: { color: 'rgb(var(--ok-rgb) / 0.15)', border: 'rgb(var(--ok-rgb) / 0.3)', text: 'rgb(var(--ok-text))', dot: '#22c55e' },
  medium: { color: 'rgb(var(--warn-rgb) / 0.15)', border: 'rgb(var(--warn-rgb) / 0.3)', text: 'rgb(var(--warn-text))', dot: '#eab308' },
  weak: { color: 'rgb(var(--bad-rgb) / 0.15)', border: 'rgb(var(--bad-rgb) / 0.3)', text: 'rgb(var(--bad-text))', dot: '#ef4444' },
};

// ─── Plans (light pill badges in admin) ──────────────────────────────────────

export const PLAN_COLORS: Record<TenantPlan, string> = {
  demo: 'bg-amber-100 text-amber-700',
  starter: 'bg-blue-100 text-blue-700',
  pro: 'bg-indigo-100 text-indigo-700',
  enterprise: 'bg-purple-100 text-purple-700',
};

// ─── Misc shared constants ───────────────────────────────────────────────────

export const PILLAR_COLORS = ['#3b82f6', '#8b5cf6', '#06b6d4', '#f59e0b', '#10b981'];

export const dropdownItemStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  padding: '0.6rem 1rem',
  background: 'transparent',
  border: 'none',
  color: 'rgb(var(--text-secondary))',
  fontFamily: 'Outfit, sans-serif',
  fontSize: '0.875rem',
  cursor: 'pointer',
  transition: 'background 0.15s',
};
