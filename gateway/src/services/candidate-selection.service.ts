/**
 * Decides how many variants to ask for, and which of them are worth showing.
 *
 * The spec's Phase 6 asks for two or three candidates ranked by a panel of buyer
 * agents. Built literally that is three writer calls plus three ranking calls per
 * persona — six or more model calls where there is currently one. Three changes
 * make it affordable without giving up the benefit:
 *
 *   1. **One call, N variants.** The assembled context (capability mechanism,
 *      proof with its prohibitions, signal with its non-claims, campaign fields)
 *      dwarfs a 60-80 word email. Asking one call for three variants pays for that
 *      context once instead of three times, which is where nearly all the cost is.
 *
 *   2. **No model ranker in the request path.** Buyer scores are a release filter,
 *      not market evidence — the spec says so — and a seller picking between two
 *      real options is both free and better signal than a model's opinion. The
 *      panel stays in the eval harness where it belongs.
 *
 *   3. **Variants only where they help.** High-evidence cases passed 9 of 10
 *      historically; a second option adds output tokens and a decision for no
 *      gain. Blocking cases should not generate at all. The middle band is where
 *      a choice is worth offering.
 *
 * Deduplication matters for the same reason: two variants restating one thesis
 * give the seller a false choice and cost tokens to produce.
 */
import type { EvidenceLevel } from './admission.service.js';

/** Above this trigram overlap, two variants are the same email reworded. */
export const VARIANT_DUPLICATE_THRESHOLD = 0.6;

/**
 * How many variants to request.
 *
 * `high` gets one: the first attempt is usually right, and a needless choice is a
 * cost paid in tokens and in the seller's attention. `low`/`none` also get one —
 * a weak case does not become stronger by being written three ways, and if the
 * admission gate is on it will not be written at all.
 */
export function variantCountFor(evidenceLevel: EvidenceLevel, enabled: boolean): number {
  if (!enabled) return 1;
  return evidenceLevel === 'medium' ? 2 : 1;
}

export interface Variant {
  /** 1-based, as returned by the model. */
  index: number;
  subject?: string;
  body: string;
}

function trigrams(text: string): Set<string> {
  const words = (text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + 2 < words.length; i += 1) out.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const item of a) if (b.has(item)) shared += 1;
  return shared / (a.size + b.size - shared);
}

export interface VariantSelection {
  /** Variants worth showing, first one primary. Never empty if input was non-empty. */
  kept: Variant[];
  /** Indices dropped as near-duplicates of an earlier variant. */
  droppedAsDuplicate: number[];
}

/**
 * Drop variants that duplicate an earlier one.
 *
 * Compares against everything already kept rather than only the previous variant,
 * so three near-identical variants collapse to one instead of two. The first
 * variant is always kept — dropping everything would leave the seller with
 * nothing, and a duplicate is a weak signal not a validity failure.
 */
export function selectVariants(
  variants: Variant[],
  threshold: number = VARIANT_DUPLICATE_THRESHOLD,
): VariantSelection {
  const kept: Variant[] = [];
  const keptShingles: Set<string>[] = [];
  const droppedAsDuplicate: number[] = [];

  for (const variant of variants) {
    if (!variant?.body?.trim()) continue;
    const shingles = trigrams(variant.body);

    const isDuplicate =
      kept.length > 0 && keptShingles.some((existing) => jaccard(shingles, existing) >= threshold);

    if (isDuplicate) {
      droppedAsDuplicate.push(variant.index);
      continue;
    }
    kept.push(variant);
    keptShingles.push(shingles);
  }

  return { kept, droppedAsDuplicate };
}
