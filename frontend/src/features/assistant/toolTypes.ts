export type AssistantToolName =
  | 'navigate'
  | 'get_context'
  | 'create_campaign'
  | 'start_call_simulation'
  | 'generate_email'
  | 'run_research'
  | 'search_web';

export interface NavigateToolArgs { page: 'dashboard' | 'campaigns' | 'generate' | 'research' | 'train' | 'reports' | 'profile'; campaignId?: string; }
export interface GetContextToolArgs { [key: string]: never; }
export interface CreateCampaignToolArgs { goal: string; targetCompany: string; name?: string; startResearch?: boolean; }
export interface StartCallSimulationToolArgs { callType: string; difficulty?: number; }
export interface GenerateEmailToolArgs { prospectName: string; prospectTitle: string; prospectCompany: string; framework?: 'sequence' | 'A' | 'B' | 'C'; campaignId?: string; }
export interface RunResearchToolArgs { company: string; prospectName?: string; campaignId?: string; }
export interface SearchWebToolArgs { query: string; focus?: string; }
