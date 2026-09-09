/**
 * One clock for all four scenes.
 *
 * The rail on the landing page fills over `--mkt-rail-dwell: 4s` and the deck
 * advances on that animation's `animationend` — the bar IS the timer. So the
 * scene has exactly four seconds, and the last half-second of it has to be a
 * still result: a demo whose motion is still running when the card is taken away
 * reads as a card that was interrupted.
 */
export const FPS = 30;
export const DURATION_S = 4;
export const DURATION = FPS * DURATION_S; // 120

/** The composition box: the card minus the strip that names it. See `landing.css`. */
export const WIDTH = 800;
export const HEIGHT = 477;

/**
 * The phone's own box, and it needs its own render rather than a scaled one.
 *
 * The card on a 390px screen is 340 × 172 of scene. Fitting the wide cut into it
 * is a 0.425 scale, which puts the app's 13px interface type at 5.5px — measured,
 * not estimated. Nothing about encoding or density fixes that: it is the ratio of
 * two box widths, and the only answer is a composition authored at the size it
 * will be seen.
 *
 * 380 wide is that size plus a little, so `cover` has something to crop with,
 * and 13px type arrives at about 12px on the card. Rendered at 3× for the
 * densest phones — 414 CSS px on a DPR-3 screen is 1242 device pixels.
 *
 * THE HEIGHT IS DELIBERATELY TALLER THAN THE BOX. `object-fit: cover` scales
 * until the smaller axis fills and crops the other, so the composition's ratio
 * decides WHICH edge is lost. Authored at 2:1 against a 414 × 290 card (1.43) it
 * scaled by height and threw away half the width — the warmth reading and the
 * right of every bubble went off the side. At 380 × 300 (1.27) the ratio is
 * narrower than any phone's box, so `cover` scales by WIDTH and the loss goes to
 * the foot, which is the edge the rail is already cutting and the one the owner
 * called harmless.
 */
export const NARROW_WIDTH = 380;
export const NARROW_HEIGHT = 300;
export const NARROW_SCALE = 3;

/**
 * What the fold takes, and it is a DIAGONAL, not a line.
 *
 * The deck shears every card by 6°, so the card's bottom edge is not level with
 * the stage's: it descends left to right. Measured on the page at 1440 × 900,
 * with probes planted at known local coordinates inside the card body and read
 * back through the transform:
 *
 *     x = 0%    9px cut   98% of the body visible
 *     x = 25%   30px      94%
 *     x = 50%   51px      89%
 *     x = 75%   72px      85%
 *     x = 100%  93px      80%
 *
 * THE FIRST VERSION OF THIS WAS A FLAT 392px, and it was wrong in the way that
 * costs the most: it took the right-hand corner's worst case and applied it
 * across the whole width, so every scene threw away up to 84px of perfectly
 * visible card on its left-hand side — and then left that band empty. The empty
 * space that was reported twice was not a layout that failed to fill; it was this
 * number being too cautious by a factor of two.
 *
 * `cutAt` is the reserve a column needs, given where it sits horizontally. A
 * left-hand column asks for almost nothing; a right-hand one asks for ~90px.
 */
export const cutAt = (xFraction: number) => Math.round(9 + 84 * Math.max(0, Math.min(1, xFraction)));

/**
 * The five beats, in frames. Shared by all four scenes so the deck reads as one
 * system rather than as four clips that happen to be the same length.
 */
export const BEAT = {
  /** A readable initial state before anything moves. */
  start: 0,
  /** One clear user action. */
  action: Math.round(0.4 * FPS), // 12
  /** The interface answering it. */
  response: Math.round(1.4 * FPS), // 42
  /** The result becoming legible. */
  result: Math.round(2.8 * FPS), // 84
  /** Nothing moves from here to the end. */
  hold: Math.round(3.5 * FPS), // 105
  end: DURATION,
} as const;

/**
 * The wall clock, pinned.
 *
 * `Stage` overwrites `Date.now` with this constant for the length of the render.
 * The app's components are allowed to read the clock — `CallTimer` inside
 * `PhoneFrame` does, on a one-second interval — and a render that reads real time
 * is a render that comes out differently every run: the frame you approved and
 * the frame you shipped would not be the same picture. Frozen, a component that
 * wants an elapsed time gets it from the props this workspace hands it, which are
 * derived from the frame number and nothing else.
 *
 * 2026-09-09T09:00:00Z, chosen only because it is fixed.
 */
export const FROZEN_NOW = Date.UTC(2026, 8, 9, 9, 0, 0);

/** Frames chosen for the approval contact sheet — one per beat that has a picture. */
export const STILL_FRAMES = [BEAT.action, BEAT.response, BEAT.result, DURATION - 1];
