import type { CSSProperties, ReactNode } from 'react';

/**
 * The scene's frame — the whole of it.
 *
 * There is nothing to clip here and nothing to hold back from: the card is shown
 * to its own edge and the fold takes a diagonal slice off the bottom, deeper on
 * the right than on the left. What each scene owes that slice is a bottom reserve
 * on whichever of its columns sits under the deep end, and `cutAt` in `timing.ts`
 * gives the number for a given horizontal position.
 *
 * This used to cap every scene at a flat 392px of a 477px frame, which is the
 * right-hand corner's loss charged to the whole width. The band it saved on the
 * left was not saved, it was wasted.
 */
export function SafeArea({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', ...style }}>
      {children}
    </div>
  );
}
