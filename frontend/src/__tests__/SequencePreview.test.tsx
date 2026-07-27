import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SequencePreview } from '../features/generate/SequencePreview';
import type { SequenceEmail } from '../types';

const sequence: SequenceEmail[] = [
  {
    email: 1,
    sendDay: 1,
    type: 'Problem Email',
    subject: 'A relevant problem',
    body: 'First email body',
  },
  {
    email: 2,
    sendDay: 3,
    type: 'Bubble Up',
    subject: 'Re: A relevant problem',
    body: 'Second email body',
  },
  {
    email: 3,
    sendDay: 7,
    type: 'Make It Real',
    subject: 'Re: A relevant problem',
    body: 'Third email body',
  },
  {
    email: 4,
    sendDay: 11,
    type: 'Second Problem',
    subject: 'Another problem',
    body: 'Fourth email body',
  },
  {
    email: 5,
    sendDay: 19,
    type: 'Breakup',
    subject: 'Closing the loop',
    body: 'Fifth email body',
  },
];

describe('SequencePreview Outreach handoff', () => {
  it('shows the contact email and uses reliable same-tab navigation', () => {
    render(
      <SequencePreview
        sequence={sequence}
        importId="4afce189-e3d9-4721-a118-b775fe775861"
        prospect={{
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          title: 'CTO',
          company: 'Analytical Engines',
        }}
      />,
    );

    expect(screen.getByText('Outreach contact: ada@example.com')).toBeVisible();
    const link = screen.getByRole('link', { name: 'Preload in Outreach' });
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining(
        'https://outreach-tool-olive.vercel.app/imports/neurobound#payload=',
      ),
    );
    expect(link).not.toHaveAttribute('target');
  });

  it('copies the handoff URL as a fallback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <SequencePreview
        sequence={sequence}
        importId="4afce189-e3d9-4721-a118-b775fe775861"
        prospect={{
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          title: 'CTO',
          company: 'Analytical Engines',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy handoff link' }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining('/imports/neurobound#payload='),
      ),
    );
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeVisible();
  });
});
