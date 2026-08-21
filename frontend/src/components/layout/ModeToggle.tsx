import { useTranslation } from 'react-i18next';
import { ToggleGroup, ToggleGroupItem } from '../ui/base/ToggleGroup';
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

function isMode(value: string | undefined): value is Mode {
  return value === 'train' || value === 'agent';
}

/**
 * The Train ⇄ Agent switch that sits in the centre of the app header (§2.1).
 *
 * **Text, not icons.** `STITCH_BRIEF.md` §1 asked for icon-only because the
 * reference image had context the product does not; §7 records that as two
 * abstract glyphs it was unreadable, and overrides it. The icons stay as a
 * second cue beside the words, never as the only one.
 *
 * The guard on `onValueChange` is load-bearing. Base UI models a toggle group's
 * value as an *array* even when `multiple` is false, and pressing the already
 * pressed half empties it — correct for a formatting toolbar, wrong for a mode
 * switch, which must always have exactly one half down. An empty array is
 * therefore "pressed the current mode", which is a no-op.
 */
export function ModeToggle() {
  const { t } = useTranslation('common');
  const { mode, setMode } = useMode();

  return (
    <ToggleGroup
      value={[mode]}
      onValueChange={(next) => {
        const picked = next[0];
        if (isMode(picked)) setMode(picked);
      }}
      aria-label={t('mode.label')}
    >
      <ToggleGroupItem value="train">
        {PHONE_ICON}
        {t('mode.train')}
      </ToggleGroupItem>
      <ToggleGroupItem value="agent">
        {SEND_ICON}
        {t('mode.agent')}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
