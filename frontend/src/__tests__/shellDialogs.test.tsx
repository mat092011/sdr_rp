import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

/**
 * "Dialogs trap focus and restore it on close" — a Phase 2 exit criterion.
 *
 * Worth pinning rather than eyeballing, because the whole reason `Modal` was
 * rebuilt is that none of this was true before: it closed on Esc and on an
 * overlay click and had no portal, no focus trap, no focus restore, no
 * `role="dialog"` and no scroll lock. Every dialog in the product routes through
 * these two wrappers, so a regression here is a regression everywhere.
 */

function ModalHarness({ onClose }: { onClose: () => void }) {
  return (
    <>
      <button>outside</button>
      <Modal onClose={onClose} title="Edit tenant">
        <input aria-label="name" />
        <button>save</button>
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('is a dialog with its title as the accessible name', async () => {
    render(<ModalHarness onClose={vi.fn()} />);
    const dialog = await screen.findByRole('dialog');
    // The title is wired to the dialog, not merely printed above it — the old
    // hand-rolled modal had an `<h2>` and no `role` at all.
    expect(dialog).toHaveAccessibleName('Edit tenant');
  });

  it('hides the rest of the document while it is open', async () => {
    render(<ModalHarness onClose={vi.fn()} />);
    await screen.findByRole('dialog');

    // Base UI does *not* set `aria-modal`. It marks every sibling of the portal
    // `aria-hidden` + `inert` instead, which is the stronger form: `aria-modal`
    // asks assistive tech to ignore the rest of the page, `inert` also stops the
    // pointer and the tab ring reaching it. Assert the mechanism that is really
    // there rather than the one the criterion was written with in mind.
    const inerted = [...document.querySelectorAll('[data-base-ui-inert]')];
    expect(inerted.length).toBeGreaterThan(0);
    for (const el of inerted) expect(el).toHaveAttribute('aria-hidden', 'true');

    // The button behind the backdrop is inside one of them, and the dialog is not.
    const outside = screen.getByText('outside');
    expect(inerted.some((el) => el.contains(outside))).toBe(true);
    expect(inerted.some((el) => el.contains(screen.getByRole('dialog')))).toBe(false);
  });

  it('moves focus into the dialog on open', async () => {
    render(<ModalHarness onClose={vi.fn()} />);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    // Tab containment itself is NOT asserted here: jsdom does not implement
    // `inert` (`'inert' in HTMLElement.prototype === false`), so the attribute
    // Base UI relies on is inert in the other sense and `userEvent.tab()` walks
    // straight out of the dialog. That assertion would pass or fail on jsdom's
    // behaviour rather than the product's. Keyboard containment is checked in a
    // real browser instead — see the roadmap's Phase 2 verification notes.
  });

  it('restores focus to the opener when it closes', async () => {
    const user = userEvent.setup();

    function Toggle() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          {open && (
            <Modal onClose={() => setOpen(false)} title="Edit tenant">
              <button>save</button>
            </Modal>
          )}
        </>
      );
    }

    render(<Toggle />);
    const opener = screen.getByText('open');
    await user.click(opener);
    await screen.findByRole('dialog');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ModalHarness onClose={onClose} />);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ConfirmDialog', () => {
  const props = {
    title: 'Delete tenant?',
    body: 'This cannot be undone.',
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    onConfirm: vi.fn(),
  };

  it('is an alertdialog, not a dialog', async () => {
    render(<ConfirmDialog {...props} onCancel={vi.fn()} />);
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleName('Delete tenant?');
  });

  it('survives a click on the backdrop', async () => {
    // The behavioural reason this is an AlertDialog. The `Modal` it used to be
    // built on closed on exactly this click, and clicking beside "delete this
    // tenant?" is how people delete things they meant to keep.
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...props} onCancel={onCancel} />);
    await screen.findByRole('alertdialog');

    await user.click(document.body);
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('still cancels on Escape', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...props} onCancel={onCancel} />);
    await screen.findByRole('alertdialog');
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalled();
  });

  it('builds the destructive button from the solid tokens, not bg-danger + white', async () => {
    // `bg-danger` with `text-white` measures 3.76:1 — below AA — which the
    // Phase 1 audit found on exactly this button.
    render(<ConfirmDialog {...props} onCancel={vi.fn()} />);
    const confirm = await screen.findByText('Delete');
    expect(confirm.className).toContain('bg-danger-solid');
    expect(confirm.className).toContain('text-danger-on-solid');
    expect(confirm.className).not.toContain('text-white');
  });
});
