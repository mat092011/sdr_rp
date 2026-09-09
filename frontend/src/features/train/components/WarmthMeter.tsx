import { useTranslation } from 'react-i18next';
import { warmthColor } from '../../../lib/styles';

/**
 * How the conversation is going, beside the phone (T2).
 *
 * This is the only live feedback the rep gets *during* a call — the coach report arrives afterwards
 * — and it used to be a 6px hairline under a 12px label, sized as a caption on the phone rather than
 * as the second object on the screen. It is now the second object on the screen. The recipe is
 * `.tp-warmth` in `index.css`; what is here is the reading.
 *
 * The number is stated, the word names the direction, and the fill shows both. Three carriers is not
 * an accessibility tax paid grudgingly: 6.2 says how far, "Warm" says which way, and the bar says
 * both without being read at all. Which also means the colour is never alone — the same reason the
 * value keeps its own `--*-on` text token rather than borrowing the bar's.
 *
 * Stacked rather than laid out on one line, and that has survived two redesigns. The row form fitted
 * "5.0 — Neutral" into a fixed 5rem column and wrapped it onto two lines in Ukrainian ("5.0 —
 * Нейтрально"), which is the ordinary outcome of sizing a box to English when only one of four
 * locales is English.
 */
export function WarmthMeter({ score }: { score: number }) {
  const { t } = useTranslation('train');
  /* THE READING AND THE LENGTH ARE ROUNDED DIFFERENTLY. The meter *states* a
     number to one decimal, so the score, the word, the colour and the assistive
     value all follow `shown` and stay consistent with each other. The fill is a
     *length*, and rounding a length to a whole percent is what makes a moving bar
     step: this track is wide enough that one percent is several pixels. The
     landing deck's call scene drives this from 6.4 to 7.8 over twenty-three
     frames — fourteen whole percent — so a rounded fill moved on three frames out
     of five and stood still on the other two. Clamped rather than rounded, so a
     score outside 0–10 cannot draw past the end of its track. */
  const shown = Number(score.toFixed(1));
  const pct = Math.max(0, Math.min(100, score * 10));
  const { bar, text } = warmthColor(shown);
  const label =
    shown >= 7 ? t('session.warmthWarm') : shown >= 4 ? t('session.warmthNeutral') : t('session.warmthCold');

  return (
    <div className="tp-warmth">
      <div className="tp-warmth-head">
        <span className="tp-warmth-label">{t('session.warmth')}</span>
        <span className="tp-warmth-value" style={{ color: text }}>
          <span className="tp-warmth-score">{shown.toFixed(1)}</span>
          <span className="tp-warmth-word">{label}</span>
        </span>
      </div>
      <div
        className="tp-warmth-track"
        role="meter"
        aria-valuenow={shown}
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuetext={`${shown.toFixed(1)} — ${label}`}
        aria-label={t('session.warmth')}
      >
        {/* `color` rather than `background`: the fill's gradient, its glow and its flat fallback are
            all one hue, and passing it once as `currentColor` is what keeps the three from drifting
            apart in the stylesheet. */}
        <div className="tp-warmth-fill" style={{ width: `${pct}%`, color: bar }} />
      </div>
    </div>
  );
}
