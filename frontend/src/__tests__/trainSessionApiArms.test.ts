import { afterEach, describe, expect, it, vi } from 'vitest';
import { trainSessionApi } from '../api/gateway';

// E15 — the two requests that close a call name it, so the gateway can stamp the completion row with
// the A/B arms pinned on that call. The client sends an id, never an arm.

function stubFetch() {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const sentBody = (fetchMock: ReturnType<typeof stubFetch>) =>
  JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('trainSessionApi.completeSession', () => {
  it('names the call alongside the usage it reports', async () => {
    const fetchMock = stubFetch();
    await trainSessionApi.completeSession({ mode: 'http', hintCount: 2 }, 'cs-1');
    expect(sentBody(fetchMock)).toEqual({ usage: { mode: 'http', hintCount: 2 }, callSessionId: 'cs-1' });
  });

  it('sends an empty body when there is no usage row to stamp', async () => {
    // The draft banner's report/discard paths: nothing is tracked, so there is nothing to attribute.
    const fetchMock = stubFetch();
    await trainSessionApi.completeSession(undefined, 'cs-1');
    expect(sentBody(fetchMock)).toEqual({});
  });
});

describe('trainSessionApi.releaseSessionOnUnload', () => {
  it('names the call in the beacon payload', async () => {
    const beacon = vi.fn((_url: string, _body: Blob) => true);
    vi.stubGlobal('navigator', { sendBeacon: beacon });

    expect(trainSessionApi.releaseSessionOnUnload({ bargeInCount: 1 }, 'cs-1')).toBe(true);

    const blob = beacon.mock.calls[0]![1];
    expect(blob.type).toBe('text/plain');
    expect(JSON.parse(await blob.text())).toEqual({ usage: { bargeInCount: 1 }, callSessionId: 'cs-1' });
  });
});
