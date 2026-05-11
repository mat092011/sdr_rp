import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ADMIN_LIVE_QUERY } from '../api/queryDefaults';
import { qk } from '../api/queryKeys';

function Panel({ fetcher }: { fetcher: () => Promise<string> }) {
  const { data } = useQuery({
    queryKey: qk.adminUsers,
    queryFn: fetcher,
    ...ADMIN_LIVE_QUERY,
  });
  return <div data-testid="value">{data ?? '<empty>'}</div>;
}

function Wrapper({ children, client }: { children: ReactNode; client: QueryClient }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('ADMIN_LIVE_QUERY (stale-while-revalidate)', () => {
  it('renders the cached value synchronously while revalidating in the background', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    // Prime the cache: this mirrors what happens when an admin returns to a tab they visited earlier.
    client.setQueryData(qk.adminUsers, 'cached-value');

    let resolveFetcher!: (v: string) => void;
    const fetcher = vi.fn(
      () => new Promise<string>((resolve) => { resolveFetcher = resolve; }),
    );

    render(
      <Wrapper client={client}>
        <Panel fetcher={fetcher} />
      </Wrapper>,
    );

    // Cached value is shown immediately — no spinner, no empty state.
    expect(screen.getByTestId('value').textContent).toBe('cached-value');

    // The query is in flight, revalidating in the background.
    await waitFor(() => expect(fetcher).toHaveBeenCalled());

    // When the fresh response arrives, the UI updates.
    resolveFetcher('fresh-value');
    await waitFor(() => expect(screen.getByTestId('value').textContent).toBe('fresh-value'));
  });
});
