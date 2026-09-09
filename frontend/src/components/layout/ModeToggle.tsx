import { useTranslation } from 'react-i18next';
import { ModePill } from '../ui/ModePill';
import { useMode } from '../../contexts/ModeContext';
import type { Mode } from './chrome';

const PHONE_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);

const SEND_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

/**
 * The Train ⇄ Agent switch that sits in the centre of the app header (§2.1).
 *
 * **It is the `ModePill` now (2026-09-07), and that closes decision 12.** The
 * pill was built, frozen and documented on 2026-09-02 with "sized for the 64px
 * app header and for nothing else" in its own header — and then rendered nowhere
 * but `/primitives`, while this file kept the plain `ToggleGroup` skin. The
 * landing has been showing visitors a lens for a week; signing in produced a grey
 * segmented control in its place, which makes the marketing pill a picture of a
 * control the product does not have.
 *
 * That skin is still the right answer where it is still used — the dashboard's
 * period filter, the history page's vote filter — and the pill's own header says
 * why: a lens sliding under "7d / 30d / 90d" would be nonsense. The mode switch
 * is the one control on the page that changes what the whole app is.
 *
 * **Text, not icons.** `STITCH_BRIEF.md` §1 asked for icon-only because the
 * reference image had context the product does not; §7 records that as two
 * abstract glyphs it was unreadable, and overrides it. The icons stay as a
 * second cue beside the words, never as the only one.
 *
 * **The empty-array guard moved rather than disappeared.** Base UI models a
 * toggle group's value as an *array* even when `multiple` is false, and pressing
 * the already-pressed half empties it — correct for a formatting toolbar, wrong
 * for a mode switch, which must always have exactly one half down. `useModePill`
 * inside the pill drops the empty array, so this file hands over a plain value
 * and a plain setter.
 */
export function ModeToggle() {
  const { t } = useTranslation('common');
  const { mode, setMode } = useMode();

  return (
    <ModePill<Mode>
      value={mode}
      onChange={setMode}
      label={t('mode.label')}
      options={[
        { value: 'train', label: t('mode.train'), icon: PHONE_ICON },
        { value: 'agent', label: t('mode.agent'), icon: SEND_ICON },
      ]}
    />
  );
}
