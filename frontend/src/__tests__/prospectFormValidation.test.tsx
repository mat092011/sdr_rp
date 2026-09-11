import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * Submitting the Generate form with a required field empty must say so.
 *
 * It did not. The form has no resolver, so react-hook-form never filled `errors`; validation ran
 * inside the submit handler and a failure went to `console.error` alone. The button did nothing,
 * and every error message in the markup was unreachable. This pins the visible half: the messages
 * render, the first invalid field is marked, and nothing is sent.
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

// Preflight calls the gateway; it is not what this test is about.
vi.mock('../features/generate/PreflightPanel', () => ({ PreflightPanel: () => null }));

import { ProspectForm } from '../features/generate/ProspectForm';

describe('ProspectForm validation', () => {
  it('shows field errors and does not submit when required fields are empty', async () => {
    const onSubmit = vi.fn();
    render(<ProspectForm onSubmit={onSubmit} isLoading={false} />);

    fireEvent.click(screen.getByRole('button', { name: 'form.submit' }));

    await waitFor(() => expect(screen.getByText('errors.prospectName')).toBeTruthy());
    expect(screen.getByText('errors.prospectTitle')).toBeTruthy();
    expect(screen.getByText('errors.company')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('form.fixErrors');
    expect(screen.getByLabelText(/form\.fullName/).getAttribute('aria-invalid')).toBe('true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits once the required fields are filled', async () => {
    const onSubmit = vi.fn();
    render(<ProspectForm onSubmit={onSubmit} isLoading={false} />);

    fireEvent.change(screen.getByLabelText(/form\.fullName/), { target: { value: 'Anna Lindqvist' } });
    fireEvent.change(screen.getByLabelText(/form\.title/), { target: { value: 'VP of Operations' } });
    fireEvent.change(screen.getByLabelText(/form\.company/), { target: { value: 'Baltic Hauliers' } });
    fireEvent.click(screen.getByRole('button', { name: 'form.submit' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ prospectName: 'Anna Lindqvist', option: 'sequence' });
  });
});
