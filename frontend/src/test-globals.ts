/**
 * Globals that have to exist BEFORE react-dom is imported.
 *
 * This is the first entry in `setupFiles` and it deliberately imports nothing:
 * ES imports are hoisted, so anything written in `test-setup.ts` — which pulls in
 * `@testing-library/react`, and react-dom with it — runs too late for the one
 * stub below.
 */
/**
 * jsdom ships no `AnimationEvent`, and React reads that absence as a browser too
 * old for unprefixed animation events: `getVendorPrefixedEventName` falls back to
 * `webkitAnimationEnd`, and every `onAnimationEnd` in the tree then listens for an
 * event nothing dispatches. It fails silently and in the one direction a test
 * cannot see — the handler is attached, it is simply attached to the wrong name.
 *
 * That matters here beyond tidiness: the showcase's carousel ADVANCES on
 * `onAnimationEnd` (the rail's fill is its clock — see `ShowcaseRail`), so without
 * this stub the autoplay is untestable rather than merely untested.
 *
 * The stub is the real interface's three fields and nothing else; it has to exist
 * before `react-dom` is imported, which is what `setupFiles` guarantees.
 */
class AnimationEventStub extends Event {
  readonly animationName: string;
  readonly elapsedTime: number;
  readonly pseudoElement: string;

  constructor(type: string, init: AnimationEventInit = {}) {
    super(type, init);
    this.animationName = init.animationName ?? '';
    this.elapsedTime = init.elapsedTime ?? 0;
    this.pseudoElement = init.pseudoElement ?? '';
  }
}
globalThis.AnimationEvent ??= AnimationEventStub as unknown as typeof AnimationEvent;
