import { describe, it, expect } from 'vitest';

import { resolveHandoffCampaign } from '../lib/campaignId';

/**
 * Research -> Generate handoff: which campaign the signal travels with.
 *
 * Opening a saved run from a campaign uses `/research?runId=<id>`, which carries no `campaignId`
 * in the URL. The page-level `campaignId` is therefore undefined, while the loaded run knows its
 * own campaign. Reading the page-level value dropped the campaign on the way to Generate, so a
 * second signal from an existing run generated without campaign context — and the only way to get
 * it back was to pay for a fresh research inside the campaign.
 *
 * The rule under test: the run's own campaign wins, because campaign context is interpolated into
 * the research prompt, so the signal is already framed for that campaign.
 */

const CAMPAIGN = 'f8781cb7-b642-46e6-970a-150757b83161';
const OTHER = '11111111-2222-3333-4444-555555555555';

describe('research signal handoff — campaign resolution', () => {
  it('keeps the campaign when a saved run is opened without one in the URL', () => {
    // `/research?runId=<id>` from the campaign page: this is the reported bug.
    expect(resolveHandoffCampaign({ campaignId: CAMPAIGN }, undefined)).toBe(CAMPAIGN);
  });

  it('prefers the run over a different campaign in the URL', () => {
    // The signal was framed by the campaign that produced it, not by where the user is browsing.
    expect(resolveHandoffCampaign({ campaignId: CAMPAIGN }, OTHER)).toBe(CAMPAIGN);
  });

  it('falls back to the page campaign for a standalone run', () => {
    expect(resolveHandoffCampaign({ campaignId: null }, CAMPAIGN)).toBe(CAMPAIGN);
  });

  it('stays undefined when neither side has one', () => {
    expect(resolveHandoffCampaign({ campaignId: null }, undefined)).toBeUndefined();
    expect(resolveHandoffCampaign(null, undefined)).toBeUndefined();
  });

  it('a fresh run in a campaign carries it either way', () => {
    // setFocusedRun after a new research stores `campaignId ?? null`, so both agree here.
    expect(resolveHandoffCampaign({ campaignId: CAMPAIGN }, CAMPAIGN)).toBe(CAMPAIGN);
  });
});
