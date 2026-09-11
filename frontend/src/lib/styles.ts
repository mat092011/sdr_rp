import type { CSSProperties } from 'react';
import type { TenantPlan } from '../types';
import { buttonClass } from '../components/ui/buttonClass';

/**
 * Single source of truth for the shared design constants that must stay JS
 * objects (dynamic lookup by key). Colour backgrounds/borders are expressed via
 * the semantic CSS variables defined in `index.css`; lighter text shades stay
 * as hex literals (they are tints, not the base token).
 */

// ─── Surface / input class combos (token-backed Tailwind) ────────────────────

/** Glassmorphism card: replaces the duplicated inline CARD_STYLE objects. */
export const cardClass = 'bg-surface-card/60 border border-brand/15 backdrop-blur-card';

/**
 * Form input: replaces the duplicated inline INPUT_STYLE objects.
 *
 * On a coarse pointer the text steps up to 16px and the box to the 44px touch
 * floor. Below 16px iOS Safari zooms the whole page on focus and leaves it
 * zoomed after blur, which on the Generate form meant every field tap threw the
 * layout sideways. `hover:` on the border so a pointer finds the field before
 * it clicks, and `disabled:` so a locked field stops looking editable.
 */
export const inputClass =
  'bg-surface-input/70 border border-brand/30 text-content-primary rounded-lg px-3 py-2 text-sm ' +
  'placeholder-content-faint transition-[border-color,box-shadow] duration-(--dur-fast) hover:border-brand/50 ' +
  'focus:outline-hidden focus:border-brand/60 focus:ring-2 focus:ring-brand-600/70 ' +
  'disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:min-h-11 pointer-coarse:text-base';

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

/**
 * Modal/footer button class combos — aliases of the shared button vocabulary now.
 *
 * They were their own recipes: a solid `bg-brand-600` primary beside the gradient
 * one every other screen used, and a "secondary" with no border that read as
 * loose text. Thirty-odd call sites across the admin modals and Account use
 * them, so they are re-pointed here rather than rewritten one by one — every
 * modal footer picks up the same primary, focus ring and disabled state.
 */
export const btnPrimary = buttonClass({ variant: 'primary', className: 'flex-1' });
export const btnSecondary = buttonClass({ variant: 'secondary', className: 'flex-1' });

/** Compact inline button combos — Account edit/save, registry rows, prompt editors. */
export const btnXsPrimary = buttonClass({ variant: 'primary', size: 'sm' });
export const btnXsSecondary = buttonClass({ variant: 'secondary', size: 'sm' });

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
  if (score >= 7) return { bar: 'var(--color-success)', text: 'var(--color-success-on)' };
  if (score >= 4) return { bar: 'var(--color-warning)', text: 'var(--color-warning-on)' };
  return { bar: 'var(--color-danger)', text: 'var(--color-danger-on)' };
}

// ─── Grades (A–F) ────────────────────────────────────────────────────────────

export interface ToneStyle {
  bg: string;
  text: string;
  border: string;
}

/**
 * Grades need five steps where the semantic states give four, so D is the one
 * position on the scale with a token of its own (`grade-d`) rather than a state.
 */
export const GRADE_STYLES: Record<string, ToneStyle> = {
  A: { bg: 'var(--color-success-surface)', text: 'var(--color-success-on)', border: 'var(--color-success-border)' },
  B: { bg: 'var(--color-info-surface)', text: 'var(--color-info-on)', border: 'var(--color-info-border)' },
  C: { bg: 'var(--color-warning-surface)', text: 'var(--color-warning-on)', border: 'var(--color-warning-border)' },
  D: { bg: 'var(--color-grade-d-surface)', text: 'var(--color-grade-d-on)', border: 'var(--color-grade-d-border)' },
  F: { bg: 'var(--color-danger-surface)', text: 'var(--color-danger-on)', border: 'var(--color-danger-border)' },
};

export const GRADE_FALLBACK: ToneStyle = {
  bg: 'var(--color-brand-surface)',
  text: 'var(--color-brand-on)',
  border: 'var(--color-brand-border)',
};

/** Score (0–10) → bar/text colour, shared by the report's ScoreBar + warmth indicators. */
export function scoreColor(score: number): string {
  return score >= 7
    ? 'var(--color-success-on)'
    : score >= 5
      ? 'var(--color-warning-on)'
      : 'var(--color-danger-on)';
}

// ─── Difficulty (1–3) ────────────────────────────────────────────────────────

export interface DifficultyStyle {
  color: string;
  activeColor: string;
  borderActive: string;
  borderInactive: string;
  text: string;
}

/**
 * Selected/unselected difficulty tiles. These keep their own alphas rather than
 * using the shared surface token: the whole control works by the active tile
 * being visibly denser than its neighbours, so the contrast between the two
 * states is the point and a single surface value would flatten it.
 */
export const DIFFICULTY_STYLES: Record<1 | 2 | 3, DifficultyStyle> = {
  1: {
    color: 'var(--color-success-surface)',
    activeColor: 'rgb(var(--ok-rgb) / 0.25)',
    borderActive: '2px solid rgb(var(--ok-rgb) / 0.6)',
    borderInactive: '2px solid rgb(var(--ok-rgb) / 0.2)',
    text: 'var(--color-success-on)',
  },
  2: {
    color: 'var(--color-warning-surface)',
    activeColor: 'rgb(var(--warn-rgb) / 0.25)',
    borderActive: '2px solid rgb(var(--warn-rgb) / 0.6)',
    borderInactive: '2px solid rgb(var(--warn-rgb) / 0.2)',
    text: 'var(--color-warning-on)',
  },
  3: {
    color: 'var(--color-danger-surface)',
    activeColor: 'rgb(var(--bad-rgb) / 0.25)',
    borderActive: '2px solid rgb(var(--bad-rgb) / 0.6)',
    borderInactive: '2px solid rgb(var(--bad-rgb) / 0.2)',
    text: 'var(--color-danger-on)',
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
  strong: { color: 'var(--color-success-surface)', border: 'var(--color-success-border)', text: 'var(--color-success-on)', dot: 'var(--color-success)' },
  medium: { color: 'var(--color-warning-surface)', border: 'var(--color-warning-border)', text: 'var(--color-warning-on)', dot: 'var(--color-warning)' },
  weak: { color: 'var(--color-danger-surface)', border: 'var(--color-danger-border)', text: 'var(--color-danger-on)', dot: 'var(--color-danger)' },
};

// ─── Plans (pill badges in admin) ────────────────────────────────────────────

/**
 * These were `bg-amber-100 text-amber-700` and friends — baked light-mode values
 * that rendered identically in dark mode, so the badges sat as pale pills on a
 * near-black admin table.
 *
 * The mapping onto state tokens is deliberate rather than decorative: a demo
 * tenant is time-limited and expires, which is genuinely a warning; the paid
 * tiers climb info → brand → success. Four distinguishable hues, no new
 * taxonomy, and both themes handled.
 */
export const PLAN_COLORS: Record<TenantPlan, string> = {
  demo: 'bg-warning-surface text-warning-on',
  starter: 'bg-info-surface text-info-on',
  pro: 'bg-brand-surface text-brand-on',
  enterprise: 'bg-success-surface text-success-on',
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
  fontFamily: 'var(--font-display)',
  fontSize: '0.875rem',
  cursor: 'pointer',
  transition: 'background var(--dur-fast)',
};
