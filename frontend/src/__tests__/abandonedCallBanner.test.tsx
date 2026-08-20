import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { AbandonedCallBanner } from '../features/train/components/AbandonedCallBanner';
import i18n from '../i18n';

const label = (key: string) => i18n.t(`abandonedBanner.${key}`, { ns: 'train' });

function renderBanner(overrides?: { isReporting?: boolean }) {
  const onReport = vi.fn();
  const onDiscard = vi.fn();
  render(
    <AbandonedCallBanner
      callTypeLabel="Cold call"
      turnCount={6}
      isReporting={overrides?.isReporting ?? false}
      onReport={onReport}
      onDiscard={onDiscard}
    />,
  );
  return { onReport, onDiscard };
}

describe('AbandonedCallBanner', () => {
  it('offers a report and a delete, never a resume', () => {
    renderBanner();

    expect(screen.getByText(label('title'))).toBeInTheDocument();
    expect(screen.getByText(label('report'))).toBeInTheDocument();
    expect(screen.getByText(label('discard'))).toBeInTheDocument();
  });

  it('names the call type and how much of it was captured', () => {
    renderBanner();
    expect(screen.getByText(/Cold call/)).toBeInTheDocument();
    expect(screen.getByText(/6/)).toBeInTheDocument();
  });

  it('routes each action to its own handler', () => {
    const { onReport, onDiscard } = renderBanner();

    fireEvent.click(screen.getByText(label('report')));
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(onDiscard).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText(label('discard')));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it('locks both actions while the report is being built', () => {
    // The report action navigates away, so a second click would fire a second coach run — billed,
    // and racing the first.
    const { onReport, onDiscard } = renderBanner({ isReporting: true });

    fireEvent.click(screen.getByText(label('reporting')));
    fireEvent.click(screen.getByText(label('discard')));

    expect(onReport).not.toHaveBeenCalled();
    expect(onDiscard).not.toHaveBeenCalled();
  });
});
