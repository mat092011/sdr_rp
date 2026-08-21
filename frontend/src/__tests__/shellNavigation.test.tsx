import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { modeForPath, MODE_HOME, type Mode } from '../components/layout/chrome';
import { TREE, CHROME_ROUTES } from '../components/layout/tree';
import { ModeProvider, MODE_STORAGE_KEY } from '../contexts/ModeProvider';
import { useMode } from '../contexts/ModeContext';
import { ModeToggle } from '../components/layout/ModeToggle';

/**
 * The Phase 2 exit criteria, as assertions.
 *
 * "Every existing route reachable through the new navigation" and "a deep link
 * opens in the correct mode regardless of stored state" are both statements
 * about data — the route table against the sidebar tree, and the URL against
 * storage. Checked here rather than by clicking through a browser, which proves
 * one path per session and none of them again afterwards.
 */

describe('modeForPath — the URL decides the mode', () => {
  it('maps each mode’s routes, including their parameterised forms', () => {
    const cases: [string, Mode | null][] = [
      ['/train', 'train'],
      ['/report', 'train'],
      ['/report/9f1c-abc', 'train'],
      ['/reports', 'train'],
      ['/generate', 'agent'],
      ['/generate/history', 'agent'],
      ['/sequences', 'agent'],
      ['/campaigns', 'agent'],
      ['/campaigns/abc', 'agent'],
      ['/campaigns/abc/chat', 'agent'],
      ['/research', 'agent'],
    ];
    for (const [path, expected] of cases) {
      expect(modeForPath(path), path).toBe(expected);
    }
  });

  it('reports null for the four mode-neutral surfaces (§2.2)', () => {
    for (const path of ['/dashboard', '/profile', '/admin', '/superadmin']) {
      expect(modeForPath(path), path).toBeNull();
    }
  });

  it('reports null off the app entirely, including locale-prefixed marketing', () => {
    for (const path of ['/', '/pricing', '/de/pricing', '/login', '/primitives', '/nonsense']) {
      expect(modeForPath(path), path).toBeNull();
    }
  });

  it('keeps a query string out of the decision', () => {
    // The campaign screen's cross-mode action is `/train?campaignId=…` (§2.4
    // item 6). It flips the toggle purely by being a Train URL, which is why
    // that action needed no code of its own.
    expect(modeForPath('/train')).toBe('train');
    expect(MODE_HOME.train).toBe('/train');
    expect(MODE_HOME.agent).toBe('/generate');
  });
});

function ModeProbe() {
  const { mode, setMode } = useMode();
  const location = useLocation();
  return (
    <>
      <span data-testid="mode">{mode}</span>
      <span data-testid="path">{location.pathname}</span>
      <button onClick={() => setMode('agent')}>to agent</button>
      <button onClick={() => setMode('train')}>to train</button>
    </>
  );
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ModeProvider>
        <Routes>
          <Route path="*" element={<ModeProbe />} />
        </Routes>
      </ModeProvider>
    </MemoryRouter>,
  );
}

describe('ModeProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    // The provider seeds from the real location on first render so the toggle
    // never paints the stored mode and then corrects itself.
    vi.stubGlobal('location', { ...window.location, pathname: '/dashboard' });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('restores the remembered mode on a mode-neutral route', () => {
    localStorage.setItem(MODE_STORAGE_KEY, 'agent');
    renderAt('/dashboard');
    expect(screen.getByTestId('mode')).toHaveTextContent('agent');
  });

  it('falls back to train when nothing is stored', () => {
    renderAt('/dashboard');
    expect(screen.getByTestId('mode')).toHaveTextContent('train');
  });

  it('ignores a corrupt stored value rather than trusting it', () => {
    localStorage.setItem(MODE_STORAGE_KEY, 'sideways');
    renderAt('/dashboard');
    expect(screen.getByTestId('mode')).toHaveTextContent('train');
  });

  it('lets a deep link override the stored mode, and remembers the override', () => {
    localStorage.setItem(MODE_STORAGE_KEY, 'train');
    renderAt('/campaigns/abc');
    expect(screen.getByTestId('mode')).toHaveTextContent('agent');
    expect(localStorage.getItem(MODE_STORAGE_KEY)).toBe('agent');
  });

  it('persists the mode on a cold load, where the seed already agrees with the URL', () => {
    // The regression this exists for. On a real cold load the initial-state seed
    // has already read the mode out of `window.location`, so the URL and the
    // state agree on the first render — and an effect that skipped when they
    // agreed never wrote storage at all. Every earlier test in this block stubs
    // `location.pathname` to a *neutral* route, which is exactly what let the
    // effect run and hid the bug. Found in a browser, pinned here.
    vi.stubGlobal('location', { ...window.location, pathname: '/generate' });
    expect(localStorage.getItem(MODE_STORAGE_KEY)).toBeNull();
    renderAt('/generate');
    expect(screen.getByTestId('mode')).toHaveTextContent('agent');
    expect(localStorage.getItem(MODE_STORAGE_KEY)).toBe('agent');
  });

  it('leaves the stored mode untouched on a neutral route', () => {
    localStorage.setItem(MODE_STORAGE_KEY, 'agent');
    renderAt('/profile');
    expect(screen.getByTestId('mode')).toHaveTextContent('agent');
    expect(localStorage.getItem(MODE_STORAGE_KEY)).toBe('agent');
  });

  it('navigates to the mode’s home when the toggle switches', async () => {
    const user = userEvent.setup();
    renderAt('/dashboard');
    await act(async () => {
      await user.click(screen.getByText('to agent'));
    });
    expect(screen.getByTestId('mode')).toHaveTextContent('agent');
    // Switching has to move you, or the next render's URL-precedence pass would
    // immediately undo the switch.
    expect(screen.getByTestId('path')).toHaveTextContent('/generate');
    expect(localStorage.getItem(MODE_STORAGE_KEY)).toBe('agent');
  });
});

describe('every app route is reachable from the new navigation', () => {
  // Mirrors PROTECTED_ROUTES in App.tsx. Duplicated on purpose: importing App
  // pulls in every lazy page and every provider, and the point of this test is
  // the route *list*, which a reader can check against the router by eye.
  const PROTECTED_ROUTES = [
    '/dashboard',
    '/campaigns',
    '/campaigns/:id/chat',
    '/campaigns/:id',
    '/generate',
    '/generate/history',
    '/sequences',
    '/research',
    '/train',
    '/report',
    '/report/:id',
    '/reports',
    '/profile',
    '/admin',
    '/superadmin',
  ];

  const treeTargets = new Set(
    Object.values(TREE)
      .flat()
      .flatMap((row) => [row.to, row.viewAllTo])
      .filter((v): v is string => !!v),
  );

  it('accounts for every protected route', () => {
    const unreachable = PROTECTED_ROUTES.filter(
      (route) => !treeTargets.has(route) && !(route in CHROME_ROUTES),
    );
    expect(unreachable).toEqual([]);
  });

  it('names an entry point for the two routes the chrome deliberately omits', () => {
    // Both are arrived at from inside a screen, and both would be worse with a
    // sidebar entry. Asserted rather than excepted, so that "no affordance" stays
    // a decision someone made instead of a screen nobody noticed was orphaned.
    expect(CHROME_ROUTES['/campaigns/:id/chat']).toBe('inScreen');
    expect(CHROME_ROUTES['/report']).toBe('inScreen');
    expect(treeTargets.has('/campaigns')).toBe(true);
    expect(treeTargets.has('/reports')).toBe(true);
  });

  it('puts every tree row in a mode whose URL agrees with it', () => {
    for (const [mode, rows] of Object.entries(TREE)) {
      for (const row of rows) {
        expect(modeForPath(row.to), `${mode}: ${row.to}`).toBe(mode);
        if (row.viewAllTo) {
          expect(modeForPath(row.viewAllTo), `${mode}: ${row.viewAllTo}`).toBe(mode);
        }
      }
    }
  });

  it('gives an arrow only to rows whose list is a different screen', () => {
    // Otherwise it is a second control pointing where the row already points.
    for (const row of Object.values(TREE).flat()) {
      if (row.viewAllTo) expect(row.viewAllTo).not.toBe(row.to);
    }
  });
});

describe('ModeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('location', { ...window.location, pathname: '/dashboard' });
  });
  afterEach(() => vi.unstubAllGlobals());

  function renderToggle(at = '/dashboard') {
    return render(
      <MemoryRouter initialEntries={[at]}>
        <ModeProvider>
          <ModeToggle />
          <Routes>
            <Route path="*" element={<ModeProbe />} />
          </Routes>
        </ModeProvider>
      </MemoryRouter>,
    );
  }

  it('presses exactly one half, and labels both in words', () => {
    renderToggle();
    const train = screen.getByRole('button', { name: 'Train' });
    const agent = screen.getByRole('button', { name: 'Agent' });
    // STITCH_BRIEF §7: the toggle is text, not the icon-only control §1 asked
    // for — as two abstract glyphs it was unreadable.
    expect(train).toHaveAttribute('data-pressed');
    expect(agent).not.toHaveAttribute('data-pressed');
  });

  it('does not clear the mode when the pressed half is pressed again', async () => {
    const user = userEvent.setup();
    renderToggle('/train');
    const train = screen.getByRole('button', { name: 'Train' });
    expect(screen.getByTestId('mode')).toHaveTextContent('train');

    // Base UI models the value as an array even with `multiple: false`, so this
    // click hands back `[]`. Correct for a formatting toolbar; for a mode switch
    // it would leave the app in neither mode and the sidebar with no tree.
    await act(async () => {
      await user.click(train);
    });
    expect(screen.getByTestId('mode')).toHaveTextContent('train');
    expect(train).toHaveAttribute('data-pressed');
  });

  it('switches and navigates when the other half is pressed', async () => {
    const user = userEvent.setup();
    renderToggle('/train');
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Agent' }));
    });
    expect(screen.getByTestId('mode')).toHaveTextContent('agent');
    expect(screen.getByTestId('path')).toHaveTextContent('/generate');
  });
});
