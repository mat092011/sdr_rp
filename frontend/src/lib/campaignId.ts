/**
 * A campaign id reaches the Generate and Research pages from three places: the voice assistant's
 * tool arguments, `location.state`, and a `?campaignId=` query parameter. Two of those are
 * attacker- or model-controlled, and the gateway validates the field as a UUID — so anything else
 * turns the whole request into a 400 the user reads as "the feature is broken".
 *
 * That is exactly what happened: `run_research` declares `campaignId` as a bare string, the model
 * filled it with the campaign's *name*, and both pages resolved it with `?? ` — which only falls
 * through on null/undefined, so the name (and an empty `?campaignId=`) survived into the request.
 * Research answered 400 "Invalid uuid" with no hint of where the value came from, and it worked
 * again after a reload only because that cleared the navigation state.
 *
 * Dropping an unusable id is the right failure: the campaign link is an optional association, and
 * losing it costs less than refusing to run the research at all.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function asCampaignId(value: unknown): string | undefined {
  return typeof value === 'string' && UUID_RE.test(value) ? value : undefined;
}

/**
 * Which campaign a Research signal travels to Generate with.
 *
 * The run that produced the signal wins over whatever campaign the URL happens to name. Campaign
 * context (product, pain points, ICP) is interpolated into the research prompt, so a signal found
 * inside a campaign is already framed for that sale; carrying a different campaign — or none —
 * would generate copy against the wrong product.
 *
 * This mattered because opening a saved run from the campaign page uses `/research?runId=<id>`,
 * which carries no `campaignId`. Reading the page-level value there dropped the campaign, and the
 * only way to get it back was to pay for a fresh research inside the campaign.
 */
export function resolveHandoffCampaign(
  focusedRun: { campaignId: string | null } | null | undefined,
  pageCampaignId: string | undefined,
): string | undefined {
  return asCampaignId(focusedRun?.campaignId) ?? pageCampaignId;
}
