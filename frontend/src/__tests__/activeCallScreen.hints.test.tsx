import { describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';

import { ActiveCallScreen } from '../features/train/components/ActiveCallScreen';
import type { CoachHint } from '../features/train/useCoachHints';
import i18n from '../i18n';

const label = (key: string) => i18n.t(`session.${key}`, { ns: 'train' });

/**
 * The live coach is visible on a call without being asked for.
 *
 * This is the regression the feature shipped with and nobody caught: the panel used to render only
 * on the Realtime lane *and* only inside the transcript block, which defaults to collapsed. Three
 * gates deep on a lane one demo tenant had, it was unreachable in practice for a quarter. The first
 * test below is the one that would have failed then.
 */

const hints: CoachHint[] = [
  { id: 'a', text: 'Ask what they tried before.', at: 1 },
  { id: 'b', text: 'Name the problem before the product.', at: 2 },
];

function renderScreen(overrides?: { hints?: CoachHint[]; hintsEnabled?: boolean; onToggleHints?: () => void }) {
  render(
    <ActiveCallScreen
      persona={{ name: 'Alex Morgan', title: 'VP Sales', company: 'Acme' }}
      callTypeLabel="Cold call"
      warmthScore={5}
      startedAt={Date.now()}
      connection="live"
      transcript={[{ role: 'prospect', content: 'Yeah?', timestamp: 1 }]}
      streamingContent=""
      interimTranscript={{ settled: '', pending: '' }}
      isRecording={false}
      hideOpenerText={false}
      isProcessingState={false}
      muted={false}
      onToggleMute={vi.fn()}
      errorMessage={null}
      onEndCall={vi.fn()}
      audioRef={createRef<HTMLAudioElement>()}
      hints={overrides?.hints ?? hints}
      hintsEnabled={overrides?.hintsEnabled ?? true}
      onToggleHints={overrides?.onToggleHints ?? vi.fn()}
    />,
  );
}

describe('ActiveCallScreen — live coach', () => {
  it('shows the coach without the transcript being opened', () => {
    renderScreen();

    // The transcript is still shut — the panel is beside the phone, with the warmth meter.
    expect(screen.getByRole('button', { name: label('showTranscript') })).toBeTruthy();
    expect(screen.getByText(label('coach.title'))).toBeTruthy();
    expect(screen.getByText('Name the problem before the product.')).toBeTruthy();
  });

  it('shows the newest hint and keeps the older ones', () => {
    renderScreen();
    const rendered = screen.getAllByText(/Ask what they tried before\.|Name the problem before the product\./);
    expect(rendered).toHaveLength(2);
  });

  it('hides the hints but keeps the coach reachable when toggled off', () => {
    renderScreen({ hintsEnabled: false });

    expect(screen.getByText(label('coach.title'))).toBeTruthy();
    expect(screen.queryByText('Name the problem before the product.')).toBeNull();
    // The toggle has to say how to get them back, or hiding the coach is a one-way door.
    expect(screen.getByRole('button', { name: label('coach.show') })).toBeTruthy();
  });

  it('reports a toggle to its owner', () => {
    const onToggleHints = vi.fn();
    renderScreen({ onToggleHints });

    fireEvent.click(screen.getByRole('button', { name: label('coach.hide') }));
    expect(onToggleHints).toHaveBeenCalledTimes(1);
  });

  it('says where the tips will come from before the first one arrives', () => {
    renderScreen({ hints: [] });
    expect(screen.getByText(label('coach.empty'))).toBeTruthy();
  });
});
