export const ASSISTANT_TOOLS = [
  {
    type: 'function',
    name: 'navigate',
    description: 'Open an app page for the user.',
    parameters: {
      type: 'object',
      properties: {
        page: { type: 'string', enum: ['dashboard', 'campaigns', 'generate', 'research', 'train', 'reports', 'profile'] },
        campaignId: { type: 'string', description: 'Open a specific campaign detail; page must be campaigns.' },
      },
      required: ['page'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'get_context',
    description: "Get the user's current page and their campaign list (id, name, status); call before referencing campaigns.",
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    type: 'function',
    name: 'create_campaign',
    description: 'Create a new outreach campaign; confirm goal and target company with the user out loud before calling.',
    parameters: {
      type: 'object',
      properties: {
        goal: { type: 'string' },
        targetCompany: { type: 'string' },
        name: { type: 'string', description: "Optional; defaults to '<targetCompany> outreach'." },
        startResearch: { type: 'boolean' },
      },
      required: ['goal', 'targetCompany'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'start_call_simulation',
    description: 'Start a practice sales call; this ends the assistant conversation and opens the Train screen.',
    parameters: {
      type: 'object',
      properties: {
        callType: { type: 'string', enum: ['cold_call', 'discovery', 'demo', 'closing', 'negotiation'] },
        difficulty: { type: 'integer', minimum: 1, maximum: 3 },
      },
      required: ['callType'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'generate_email',
    description: 'Generate outreach email(s) for a prospect; ask for missing name, title, or company.',
    parameters: {
      type: 'object',
      properties: {
        prospectName: { type: 'string' },
        prospectTitle: { type: 'string' },
        prospectCompany: { type: 'string' },
        framework: { type: 'string', enum: ['sequence', 'A', 'B', 'C'] },
        campaignId: { type: 'string', description: 'Campaign UUID, taken verbatim from get_context. Omit it entirely if you do not have one — never pass a campaign name or a placeholder.' },
      },
      required: ['prospectName', 'prospectTitle', 'prospectCompany'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'run_research',
    description: 'Run AI research on a company; confirm the company name out loud before calling.',
    parameters: {
      type: 'object',
      properties: {
        company: { type: 'string' },
        prospectName: { type: 'string' },
        campaignId: { type: 'string', description: 'Campaign UUID, taken verbatim from get_context. Omit it entirely if you do not have one — never pass a campaign name or a placeholder.' },
      },
      required: ['company'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'search_web',
    description: 'Search the web for current information about companies, people, news, or facts. Use it whenever the user asks about anything not inside the app, before answering or filling tool parameters.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        focus: { type: 'string', description: 'Optional hint such as company, person, or news.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
] as const;

export type AssistantToolName = (typeof ASSISTANT_TOOLS)[number]['name'];

export function toChatCompletionTools() {
  return ASSISTANT_TOOLS.map(({ name, description, parameters }) => ({
    type: 'function' as const,
    function: { name, description, parameters },
  }));
}
