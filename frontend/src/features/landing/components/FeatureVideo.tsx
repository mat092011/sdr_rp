import { forwardRef } from 'react';

/**
 * The scene inside a card.
 *
 * A native `<video>` and nothing else. The file it plays is rendered from this
 * app's own components by the Remotion workspace in `video/` — `video/src/scenes`
 * carries the argument for each of the four — so the picture on the card is the
 * product's real interface, at the product's real type size, at twice the card's
 * pixel density. That is the whole reason this is a file and not a live embed:
 * the same components mounted here would need the router, the query client, a
 * session and four API responses, and would still have to be animated by hand.
 *
 * EXACTLY ONE OF THE FOUR IS EVER A `<video>`, and this is a fix rather than an
 * economy. Four elements holding 1600 × 954 streams exhaust the browser's decoder
 * budget: measured on the page, cards came up with `MEDIA_ERR_DECODE`
 * (`error.code === 3`, `PIPELINE_ERROR_DECODE`) at `readyState 4` — fully
 * downloaded, refusing to decode — while the same file opened on its own played
 * without a mark on it. Cutting four elements to two moved the failure onto a
 * different pair rather than removing it, which is what identifies the cause as a
 * budget and not a file. One decoder is a number no browser refuses.
 *
 * The card behind is warmed by fetching its file into the HTTP cache instead —
 * see `useDeckPlayback` — because a second `preload="auto"` element would be a
 * second decoder and put the problem straight back. Nothing is lost visually:
 * three cards out of four show only their header strip, and the poster under the
 * throw is the scene's own final frame.
 *
 * NO CONTROLS, NO LOOP, NO AUTOPLAY ATTRIBUTE. Playback is driven from
 * `FeatureShowcase`, which already owns the only clock this section has — the
 * rail's fill. A `loop` here would be a second clock, and two clocks drift; an
 * `autoplay` attribute would start every mounted card at once, off screen, on
 * page load.
 *
 * `aria-hidden`, because the step's claim is the heading and paragraph beside the
 * deck, which are translated and in the accessibility tree. A screen reader that
 * announced this would be announcing an unnamed video for the fourth time.
 */
export const FeatureVideo = forwardRef<
  HTMLVideoElement,
  {
    /** Basename of the delivery set in `public/features`, e.g. `cta-calls`. */
    media: string;
    /**
     * The phone's cut. The wide scene is composed for an 800px card; on a 340px
     * one it scales to 0.425 and the app's 13px interface type lands at 5.5px —
     * measured, and not something a codec can fix. `-narrow` is the same story
     * authored at the size it is seen at.
     */
    narrow: boolean;
    /** Whether this card gets the one decoder. See the note above. */
    live: boolean;
  }
>(function FeatureVideo({ media, narrow, live }, ref) {
  const base = narrow ? `${media}-narrow` : media;
  const poster = `/features/${base}-poster.webp`;

  if (!live) {
    /* The same box, the same fit, no decoder. `alt=""` rather than a description:
       the step is named and explained in the column beside the deck. */
    return <img className="mkt-mock-video" src={poster} alt="" aria-hidden="true" draggable={false} />;
  }

  return (
    <video
      /* Keyed by the variant in `FeatureShowcase`: changing `<source>` children
         does not reload a video, so the phone and the wide cut have to be
         different elements rather than the same one re-pointed. */
      ref={ref}
      className="mkt-mock-video"
      muted
      playsInline
      /* The poster is the scene's own result frame, so a card that has not
         started — offline, reduced motion, a decode still in flight — is showing
         the same picture the clip ends on rather than a black box. */
      poster={poster}
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
    >
      <source src={`/features/${base}.mp4`} type="video/mp4" />
      <source src={`/features/${base}.webm`} type="video/webm" />
    </video>
  );
});
