# Graph Report - .  (2026-05-08)

## Corpus Check
- 94 files · ~58,923 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 449 nodes · 868 edges · 23 communities (20 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.75)
- Token cost: 55,540 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Train & Chat AI Routes|Train & Chat AI Routes]]
- [[_COMMUNITY_Auth & Admin UI|Auth & Admin UI]]
- [[_COMMUNITY_Campaign Chat & Prompts|Campaign Chat & Prompts]]
- [[_COMMUNITY_Admin UI Modals|Admin UI Modals]]
- [[_COMMUNITY_Platform Architecture Docs|Platform Architecture Docs]]
- [[_COMMUNITY_Public Marketing Pages|Public Marketing Pages]]
- [[_COMMUNITY_Call Simulator UI|Call Simulator UI]]
- [[_COMMUNITY_Email Generation UI|Email Generation UI]]
- [[_COMMUNITY_Tenant Service & Encryption|Tenant Service & Encryption]]
- [[_COMMUNITY_Watcher Service Pipeline|Watcher Service Pipeline]]
- [[_COMMUNITY_Research Signals UI|Research Signals UI]]
- [[_COMMUNITY_Call Reports & History|Call Reports & History]]
- [[_COMMUNITY_Gateway API Client|Gateway API Client]]
- [[_COMMUNITY_Campaign Management|Campaign Management]]
- [[_COMMUNITY_Post-Call Report UI|Post-Call Report UI]]
- [[_COMMUNITY_Watcher DB Schema|Watcher DB Schema]]
- [[_COMMUNITY_Vite Type Definitions|Vite Type Definitions]]
- [[_COMMUNITY_Train Prompts Service|Train Prompts Service]]
- [[_COMMUNITY_Framework Rationale|Framework Rationale]]

## God Nodes (most connected - your core abstractions)
1. `useTenant()` - 21 edges
2. `createAppError()` - 19 edges
3. `useAuth()` - 14 edges
4. `supabaseAdmin` - 14 edges
5. `requireTenantConsistency()` - 13 edges
6. `UserRole` - 11 edges
7. `requireRole()` - 9 edges
8. `Gateway (Node.js + Fastify + TypeScript)` - 9 edges
9. `track()` - 8 edges
10. `supabase` - 7 edges

## Surprising Connections (you probably didn't know these)
- `WatcherService (Generic subscription-alert microservice)` --semantically_similar_to--> `Gateway (Node.js + Fastify + TypeScript)`  [INFERRED] [semantically similar]
  docs/watcher-service-spec.md → CLAUDE.md
- `Neurobound вЂ” AI-Powered Sales Intelligence (brand/product name)` --conceptually_related_to--> `AI Sales Platform (Multi-Tenant)`  [EXTRACTED]
  frontend/index.html → CLAUDE.md
- `Docker Compose (gateway + frontend, optional)` --references--> `Gateway (Node.js + Fastify + TypeScript)`  [EXTRACTED]
  compose.yml → CLAUDE.md
- `Project Plan вЂ” 5 Phase Delivery Roadmap` --references--> `AI Sales Platform (Multi-Tenant)`  [EXTRACTED]
  PROJECT_PLAN.md → CLAUDE.md
- `frontend/index.html (Neurobound app entry)` --implements--> `Frontend (React 19 + TypeScript + Vite)`  [EXTRACTED]
  frontend/index.html → CLAUDE.md

## Hyperedges (group relationships)
- **Gateway Request Lifecycle: authPlugin в†’ tenantPlugin в†’ guards в†’ AI route** — claude_md_auth_plugin, claude_md_tenant_plugin, claude_md_guards, claude_md_gateway [EXTRACTED 1.00]
- **WatcherService Core Pipeline: Source в†’ Fingerprint в†’ Diff в†’ Analyzer в†’ Notifier** — watcher_spec_source_plugin, watcher_spec_fingerprint_mechanism, watcher_spec_analyzer_plugin, watcher_spec_notifier_plugin, watcher_spec_worker_pipeline [EXTRACTED 1.00]
- **SDR-WatcherService Integration: research_results в†ђ webhook в†ђ WatcherService в†’ Gateway** — watcher_spec_watcher_service, watcher_spec_watcher_webhook_route, watcher_spec_research_results_table, claude_md_gateway [EXTRACTED 1.00]

## Communities (23 total, 3 thin omitted)

### Community 0 - "Train & Chat AI Routes"
Cohesion: 0.05
Nodes (67): campaignContextSchema, chatRoutes(), DIFFICULTY_LABELS, messageSchema, schema, coachRoutes(), schema, turnSchema (+59 more)

### Community 1 - "Auth & Admin UI"
Cohesion: 0.06
Nodes (39): TenantAdminPage(), tenantApi, userApi, AcceptInvitePage(), LoginPage(), Tab, ResetPasswordPage(), CampaignChatPage() (+31 more)

### Community 2 - "Campaign Chat & Prompts"
Cohesion: 0.09
Nodes (29): bodySchema, campaignChatRoutes(), campaignRoutes(), createBodySchema, updateBodySchema, tenantPlugin, Campaign, CampaignContext (+21 more)

### Community 3 - "Admin UI Modals"
Cohesion: 0.06
Nodes (15): NewTenantForm, PLAN_COLORS, SuperAdminPage(), SuperAdminTab, TenantUsageSummary, UsageRow, UserWithTenant, MATRIX_CALL_TYPES (+7 more)

### Community 4 - "Platform Architecture Docs"
Cohesion: 0.07
Nodes (33): AI Keys Server-Side Only principle, AI Providers (OpenAI, Gemini, Anthropic), AI Sales Platform (Multi-Tenant), ai.service.ts (chatComplete, transcribe, textToSpeech), Append-Only usage_events principle (auditability), authPlugin (JWT JWKS validation, UserContext), Demo Mode (14-day trial with daily quotas), Frontend (React 19 + TypeScript + Vite) (+25 more)

### Community 5 - "Public Marketing Pages"
Cohesion: 0.09
Nodes (11): LandingPage(), NeuralNode, PlatformPage(), FAQS, Plan, PLANS, PricingPage(), PublicFooter() (+3 more)

### Community 6 - "Call Simulator UI"
Cohesion: 0.09
Nodes (20): CALL_TYPES, CARD_STYLE, DIFFICULTIES, DIFFICULTY_BORDER, INPUT_STYLE, SetupScreenProps, TrainPage(), AudioRecorderActions (+12 more)

### Community 7 - "Email Generation UI"
Cohesion: 0.12
Nodes (15): BTN_STYLE, CARD_STYLE, EmailDraftPreview(), HEADER_STYLE, parseSequence(), Props, CARD_STYLE, LocationState (+7 more)

### Community 8 - "Tenant Service & Encryption"
Cohesion: 0.22
Nodes (17): decrypt(), encrypt(), getKey(), assignOrphanedUser(), createTenant(), CreateTenantParams, getTenantAiKeyStatus(), inviteUser() (+9 more)

### Community 9 - "Watcher Service Pipeline"
Cohesion: 0.12
Nodes (16): diff.ts (computeDiff вЂ” newItems, changedItems, removedItemIds), fingerprint.ts (normalize, sha256, fingerprintItems), pipeline.ts (fetchв†’hashв†’diffв†’analyzeв†’notify worker), scheduler.ts (node-cron, pgmq queue), AnalyzerPlugin interface, Fingerprint / SHA-256 Change Detection mechanism, google_news_rss source plugin, keyword_match analyzer plugin (no LLM) (+8 more)

### Community 10 - "Research Signals UI"
Cohesion: 0.15
Nodes (12): FRAMEWORK_LABELS, Props, SignalCard(), STRENGTH_STYLES, CampaignIcp, CoachingPillar, DemoLimits, Signal (+4 more)

### Community 11 - "Call Reports & History"
Cohesion: 0.15
Nodes (7): reportsApi, ALL_CALL_TYPES, CALL_TYPE_LABELS, CallHistoryPage(), CARD_STYLE, GRADE_STYLES, CallReport

### Community 12 - "Gateway API Client"
Cohesion: 0.21
Nodes (10): aiApi, GatewayError, gatewayFetch(), getToken(), usageApi, UserProfile, CARD_STYLE, INPUT_STYLE (+2 more)

### Community 13 - "Campaign Management"
Cohesion: 0.18
Nodes (5): campaignApi, CampaignDetailPage(), CampaignsPage(), Campaign, CampaignContext

### Community 14 - "Post-Call Report UI"
Cohesion: 0.18
Nodes (7): CallSessionData, GRADE_COLORS, LocationState, PILLAR_COLORS, ReportPage(), CallType, CoachingReport

### Community 15 - "Watcher DB Schema"
Cohesion: 0.5
Nodes (4): change_log DB table (WatcherService), fetch_log DB table (WatcherService), notif_log DB table (WatcherService), watches DB table (WatcherService)

## Knowledge Gaps
- **141 isolated node(s):** `queryClient`, `PUBLIC_ROUTES`, `NAV_LINKS`, `ProtectedRouteConfig`, `PROTECTED_ROUTES` (+136 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `UserRole` connect `Train & Chat AI Routes` to `Campaign Chat & Prompts`, `Auth & Admin UI`, `Research Signals UI`, `Admin UI Modals`?**
  _High betweenness centrality (0.169) - this node is a cross-community bridge._
- **Why does `AiProvider` connect `Campaign Chat & Prompts` to `Train & Chat AI Routes`, `Research Signals UI`, `Admin UI Modals`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Why does `hasRole()` connect `Train & Chat AI Routes` to `Auth & Admin UI`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **What connects `queryClient`, `PUBLIC_ROUTES`, `NAV_LINKS` to the rest of the system?**
  _141 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Train & Chat AI Routes` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Auth & Admin UI` be split into smaller, more focused modules?**
  _Cohesion score 0.06 - nodes in this community are weakly interconnected._
- **Should `Campaign Chat & Prompts` be split into smaller, more focused modules?**
  _Cohesion score 0.09 - nodes in this community are weakly interconnected._