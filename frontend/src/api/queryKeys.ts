export const qk = {
  me: ['me'] as const,
  tenantMe: ['tenant', 'me'] as const,
  tenants: ['tenants'] as const,
  tenantUsers: (id: string) => ['tenant-users', id] as const,
  adminUsers: ['admin-users'] as const,
  adminUsage: ['admin-usage'] as const,
  adminLatency: (days: number) => ['admin-latency', days] as const,
  adminGenerateQuality: (days: number) => ['admin-generate-quality', days] as const,
  adminModelConfig: ['admin-model-config'] as const,
  adminSpend: (days: number) => ['admin-spend', days] as const,
  usageSummary: ['usage-summary'] as const,
  usageStats: ['usage-stats'] as const,
  usageActivity: ['usage-activity'] as const,
  callReports: (page: number) => ['call-reports', page] as const,
  /**
   * Call history with its call-type filter (T7). The filter is part of the key because it is part
   * of the request: `/reports?callType=` returns a different page *and* a different total, so a
   * key that ignored it would serve the previous filter's rows under the new filter's label.
   */
  callReportPage: (page: number, callType: string) => ['call-reports', page, callType] as const,
  /** Same endpoint as `callReports(1)`, five rows instead of ten — see `sidebarRecent` below. */
  dashboardRecentCalls: ['dashboard-recent-calls'] as const,
  trainAbandonedSession: ['train-abandoned-session'] as const,
  trainPromptGlobals: ['train-prompt-globals'] as const,
  aiPrompts: ['ai-prompts'] as const,
  campaigns: ['campaigns'] as const,
  campaign: (id: string) => ['campaign', id] as const,
  campaignReadiness: (id: string) => ['campaign-readiness', id] as const,
  accountNotes: ['account-notes'] as const,
  buyerSegments: ['buyer-segments'] as const,
  capabilities: ['capabilities'] as const,
  proofUnits: ['proof-units'] as const,
  generatePreflight: (
    prospectTitle: string,
    signal?: string,
    researchRunId?: string,
    signalId?: string,
    socialProof?: string,
  ) => ['generate-preflight', prospectTitle, signal, researchRunId, signalId, socialProof] as const,
  generatedEmails: (vote?: 'liked' | 'disliked' | 'unvoted') => ['generated-emails', vote ?? 'all'] as const,
  generatedEmail: (id: string) => ['generated-email', id] as const,
  researchHistory: ['research-history'] as const,
  researchHistoryGrouped: ['research-history-grouped'] as const,
  /** One company's runs, fetched when its group in the research history is expanded (A4). */
  researchByCompany: (company: string) => ['research-by-company', company] as const,
  researchRun: (id: string) => ['research-run', id] as const,
  aiKeyStatus: (id: string) => ['ai-key-status', id] as const,
  problemReports: (page: number) => ['problem-reports', page] as const,
  leadApplications: (page: number) => ['lead-applications', page] as const,
  demoSignups: (page: number) => ['demo-signups', page] as const,
  demoQuota: ['demo-quota'] as const,

  /**
   * The sidebar's recent-item dropdowns (§2.3) — deliberately *not* sharing the
   * page-level keys above.
   *
   * They read the same endpoints but ask for ten rows, while `HistoryPage` asks
   * for fifty under `generatedEmails` and `ResearchPage` asks for eight under
   * `researchHistoryGrouped`. Sharing a key with a different `limit` means
   * whichever query mounts first decides what the other one renders, silently
   * and differently per navigation order.
   */
  sidebarRecent: (feature: 'calls' | 'emails' | 'campaigns' | 'research') =>
    ['sidebar-recent', feature] as const,
};
