import type { NavigateFunction } from 'react-router-dom';
import { aiApi, campaignApi, GatewayError } from '../../api/gateway';
import { useAssistantStore } from './store';
import type {
  AssistantToolName,
  CreateCampaignToolArgs,
  GenerateEmailToolArgs,
  NavigateToolArgs,
  RunResearchToolArgs,
  SearchWebToolArgs,
  StartCallSimulationToolArgs,
} from './toolTypes';
import { asCampaignId } from '../../lib/campaignId';

type ToolResult = { output: object; cardState: 'success' | 'error'; detail?: string };

export async function executeAssistantTool(
  name: AssistantToolName,
  argsJson: string,
  helpers: { navigate: NavigateFunction; currentPath: string; language: string },
): Promise<ToolResult> {
  let args: unknown;
  try {
    args = JSON.parse(argsJson);
  } catch {
    return { output: { ok: false, error: 'invalid_arguments' }, cardState: 'error' };
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    return { output: { ok: false, error: 'invalid_arguments' }, cardState: 'error' };
  }

  try {
    switch (name) {
      case 'navigate': {
        const { page, campaignId } = args as NavigateToolArgs;
        const routes = { dashboard: '/dashboard', campaigns: '/campaigns', generate: '/generate', research: '/research', train: '/train', reports: '/reports', profile: '/profile' };
        const target = asCampaignId(campaignId);
        const route = page === 'campaigns' && target ? `/campaigns/${target}` : routes[page];
        if (!route) return { output: { ok: false, error: 'invalid_arguments' }, cardState: 'error' };
        helpers.navigate(route);
        useAssistantStore.getState().dock();
        return { output: { ok: true, page }, cardState: 'success' };
      }
      case 'get_context': {
        const campaigns = await campaignApi.list();
        return {
          output: { ok: true, currentPage: helpers.currentPath, campaigns: campaigns.slice(0, 20).map(({ id, name, status }) => ({ id, name, status })) },
          cardState: 'success',
        };
      }
      case 'create_campaign': {
        const { goal, targetCompany, name, startResearch } = args as CreateCampaignToolArgs;
        const campaignName = name ?? `${targetCompany} outreach`;
        const created = await campaignApi.create({ name: campaignName, goal });
        if (startResearch) {
          helpers.navigate('/research', { state: { assistantPrefill: { company: targetCompany, campaignId: created.id }, autoRun: true } });
        } else {
          helpers.navigate(`/campaigns/${created.id}`);
        }
        useAssistantStore.getState().dock();
        return { output: { ok: true, campaignId: created.id, name: campaignName }, cardState: 'success' };
      }
      case 'start_call_simulation': {
        const { callType, difficulty } = args as StartCallSimulationToolArgs;
        useAssistantStore.getState().setPendingHandoff({ callType, difficulty: difficulty ?? 2 });
        return { output: { ok: true, pending: 'train_handoff' }, cardState: 'success' };
      }
      case 'generate_email': {
        const { prospectName, prospectTitle, prospectCompany, framework, campaignId } = args as GenerateEmailToolArgs;
        helpers.navigate('/generate', { state: { assistantPrefill: { prospectName, prospectTitle, prospectCompany, option: framework ?? 'A', campaignId: asCampaignId(campaignId) }, autoRun: true } });
        useAssistantStore.getState().dock();
        return { output: { ok: true }, cardState: 'success' };
      }
      case 'run_research': {
        const { company, prospectName, campaignId } = args as RunResearchToolArgs;
        // The model is free to put anything in campaignId, and does — usually the campaign's name.
        // The gateway wants a UUID, so an unchecked value 400s the research it was asked to run.
        helpers.navigate('/research', { state: { assistantPrefill: { company, prospectName, campaignId: asCampaignId(campaignId) }, autoRun: true } });
        useAssistantStore.getState().dock();
        return { output: { ok: true }, cardState: 'success' };
      }
      case 'search_web': {
        const { query, focus } = args as SearchWebToolArgs;
        if (!query || typeof query !== 'string') return { output: { ok: false, error: 'invalid_arguments' }, cardState: 'error' };
        const response = await aiApi.assistantWebSearch({ query, focus, language: helpers.language });
        return { output: { ok: true, result: response.result }, cardState: 'success' };
      }
      default:
        return { output: { ok: false, error: 'unknown_tool' }, cardState: 'error' };
    }
  } catch (error) {
    if (error instanceof GatewayError) {
      return { output: { ok: false, error: error.code ?? 'request_failed', message: error.message }, cardState: 'error', detail: error.message };
    }
    return { output: { ok: false, error: 'request_failed' }, cardState: 'error' };
  }
}
