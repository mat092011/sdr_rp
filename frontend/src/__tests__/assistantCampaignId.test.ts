import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NavigateFunction } from 'react-router-dom';

import { asCampaignId } from '../lib/campaignId';
import { executeAssistantTool } from '../features/assistant/toolDispatcher';

vi.mock('../api/gateway', () => ({
  aiApi: {},
  campaignApi: { list: vi.fn(), create: vi.fn() },
  GatewayError: class extends Error {},
}));

vi.mock('../features/assistant/store', () => ({
  useAssistantStore: { getState: () => ({ dock: vi.fn(), setPendingHandoff: vi.fn() }) },
}));

/**
 * The voice assistant hands `campaignId` straight from the model's tool call into a page that
 * forwards it to a gateway route validating it as a UUID. The model filled it with the campaign's
 * *name*, so Research answered 400 "Invalid uuid" and the feature looked broken — it worked again
 * after a reload only because that dropped the navigation state.
 */

const VALID = '3f1c0f54-9a2b-4c7e-8d11-6b5a2e9c0d34';

describe('asCampaignId', () => {
  it('keeps a real UUID', () => {
    expect(asCampaignId(VALID)).toBe(VALID);
    expect(asCampaignId(VALID.toUpperCase())).toBe(VALID.toUpperCase());
  });

  it('drops everything the gateway would reject', () => {
    // The middle one is the value that actually caused the outage.
    for (const bad of ['', 'none', "McDonald's outreach", 'null', VALID.slice(0, -1), null, undefined, 42, {}]) {
      expect(asCampaignId(bad)).toBeUndefined();
    }
  });
});

describe('assistant tool dispatch — campaignId', () => {
  let navigate: ReturnType<typeof vi.fn>;
  const helpers = () => ({ navigate: navigate as unknown as NavigateFunction, currentPath: '/dashboard', language: 'en' });

  beforeEach(() => {
    navigate = vi.fn();
  });

  it('strips a made-up campaignId from run_research rather than sending it', async () => {
    await executeAssistantTool('run_research', JSON.stringify({ company: "McDonald's", campaignId: "McDonald's outreach" }), helpers());

    const [route, opts] = navigate.mock.calls[0];
    expect(route).toBe('/research');
    // The research still runs — the campaign link is optional, a 400 is not.
    expect(opts.state.assistantPrefill).toMatchObject({ company: "McDonald's", campaignId: undefined });
  });

  it('keeps a real campaignId from run_research', async () => {
    await executeAssistantTool('run_research', JSON.stringify({ company: 'Acme', campaignId: VALID }), helpers());

    expect(navigate.mock.calls[0][1].state.assistantPrefill.campaignId).toBe(VALID);
  });

  it('strips a made-up campaignId from generate_email too', async () => {
    await executeAssistantTool('generate_email', JSON.stringify({ prospectName: 'Jane', prospectCompany: 'Acme', campaignId: '' }), helpers());

    expect(navigate.mock.calls[0][1].state.assistantPrefill.campaignId).toBeUndefined();
  });

  it('does not build a campaign route from a non-UUID', async () => {
    await executeAssistantTool('navigate', JSON.stringify({ page: 'campaigns', campaignId: 'the acme one' }), helpers());

    // Falls back to the list rather than navigating to a detail page that cannot exist.
    expect(navigate).toHaveBeenCalledWith('/campaigns');
  });
});
