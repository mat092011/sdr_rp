# Graph Report - .  (2026-05-08)

## Corpus Check
- 94 files · ~58,923 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 631 nodes · 1074 edges · 63 communities (29 shown, 34 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 43 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_AI Chat Routes & Schemas|AI Chat Routes & Schemas]]
- [[_COMMUNITY_Tenant Admin & Prompt Matrix|Tenant Admin & Prompt Matrix]]
- [[_COMMUNITY_Campaign AI Chat Routes|Campaign AI Chat Routes]]
- [[_COMMUNITY_Gateway Core & Auth Plugin|Gateway Core & Auth Plugin]]
- [[_COMMUNITY_Frontend API Gateway Client|Frontend API Gateway Client]]
- [[_COMMUNITY_Auth & App Shell|Auth & App Shell]]
- [[_COMMUNITY_Public Landing Pages|Public Landing Pages]]
- [[_COMMUNITY_AI Service Layer|AI Service Layer]]
- [[_COMMUNITY_Call Simulator Feature|Call Simulator Feature]]
- [[_COMMUNITY_Super Admin Dashboard|Super Admin Dashboard]]
- [[_COMMUNITY_Campaign Management UI|Campaign Management UI]]
- [[_COMMUNITY_Prompt Override System|Prompt Override System]]
- [[_COMMUNITY_Reports & History UI|Reports & History UI]]
- [[_COMMUNITY_Call Reports Feature|Call Reports Feature]]
- [[_COMMUNITY_Email Generation Feature|Email Generation Feature]]
- [[_COMMUNITY_Prospect Research Feature|Prospect Research Feature]]
- [[_COMMUNITY_Gateway HTTP Client|Gateway HTTP Client]]
- [[_COMMUNITY_Email Draft Preview|Email Draft Preview]]
- [[_COMMUNITY_Post-Call Coaching UI|Post-Call Coaching UI]]
- [[_COMMUNITY_Campaign Backend Service|Campaign Backend Service]]
- [[_COMMUNITY_Campaign Chat UI|Campaign Chat UI]]
- [[_COMMUNITY_Email Generation Forms|Email Generation Forms]]
- [[_COMMUNITY_Campaign Data Types|Campaign Data Types]]
- [[_COMMUNITY_Call Report Types|Call Report Types]]
- [[_COMMUNITY_Vite Env Types|Vite Env Types]]
- [[_COMMUNITY_Demo Mode UX|Demo Mode UX]]
- [[_COMMUNITY_Vite Dev Proxy|Vite Dev Proxy]]
- [[_COMMUNITY_User Profile|User Profile]]
- [[_COMMUNITY_Auth Route Guards|Auth Route Guards]]
- [[_COMMUNITY_Campaign Service Types|Campaign Service Types]]
- [[_COMMUNITY_Tenant Provisioning|Tenant Provisioning]]
- [[_COMMUNITY_Watcher Cost Controls|Watcher Cost Controls]]
- [[_COMMUNITY_Watcher Pipeline|Watcher Pipeline]]
- [[_COMMUNITY_Watcher Analyzer Plugin|Watcher Analyzer Plugin]]
- [[_COMMUNITY_Project Meta|Project Meta]]
- [[_COMMUNITY_Tailwind|Tailwind]]
- [[_COMMUNITY_PostCSS|PostCSS]]
- [[_COMMUNITY_Vite Env|Vite Env]]
- [[_COMMUNITY_Usage Daily Type|Usage Daily Type]]
- [[_COMMUNITY_Prospect Form Data|Prospect Form Data]]
- [[_COMMUNITY_Campaigns Page|Campaigns Page]]
- [[_COMMUNITY_Gateway ESLint|Gateway ESLint]]
- [[_COMMUNITY_AI Response Type|AI Response Type]]
- [[_COMMUNITY_Usage Event Metadata|Usage Event Metadata]]
- [[_COMMUNITY_Event Type Enum|Event Type Enum]]
- [[_COMMUNITY_Feature Type Enum|Feature Type Enum]]
- [[_COMMUNITY_App Error Type|App Error Type]]
- [[_COMMUNITY_Prompt Interpolation|Prompt Interpolation]]
- [[_COMMUNITY_List Tenants|List Tenants]]
- [[_COMMUNITY_Update Tenant|Update Tenant]]
- [[_COMMUNITY_List Tenant Users|List Tenant Users]]
- [[_COMMUNITY_Invite User|Invite User]]
- [[_COMMUNITY_Update User|Update User]]
- [[_COMMUNITY_AI Key Status|AI Key Status]]
- [[_COMMUNITY_List All Users|List All Users]]
- [[_COMMUNITY_Assign Orphaned User|Assign Orphaned User]]
- [[_COMMUNITY_Project Plan Milestones|Project Plan Milestones]]
- [[_COMMUNITY_Watcher Source Plugin|Watcher Source Plugin]]
- [[_COMMUNITY_Watcher Notifier Plugin|Watcher Notifier Plugin]]

## God Nodes (most connected - your core abstractions)
1. `useTenant()` - 21 edges
2. `createAppError()` - 19 edges
3. `buildApp (Fastify Server Bootstrap)` - 17 edges
4. `useAuth()` - 14 edges
5. `supabaseAdmin` - 14 edges
6. `requireTenantConsistency()` - 13 edges
7. `UserRole` - 11 edges
8. `gatewayFetch Function` - 10 edges
9. `Tenants Table Migration` - 10 edges
10. `requireRole()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `SDR Platform Integration (webhook-based signal delivery)` --conceptually_related_to--> `coachRoutes (POST /ai/coach)`  [INFERRED]
  docs/watcher-service-spec.md → gateway/src/routes/ai/coach.ts
- `Demo Mode Limits (daily quotas per feature)` --rationale_for--> `track (append usage event)`  [INFERRED]
  PROJECT_PLAN.md → gateway/src/services/usage.service.ts
- `Demo Mode Limits (daily quotas per feature)` --rationale_for--> `getDailyUsage (from usage_daily aggregate)`  [INFERRED]
  PROJECT_PLAN.md → gateway/src/services/usage.service.ts
- `Multi-Provider AI Abstraction (OpenAI/Gemini/Anthropic normalization)` --rationale_for--> `CLAUDE.md Project Instructions (multi-tenant AI sales platform)`  [INFERRED]
  gateway/src/services/ai.service.ts → CLAUDE.md
- `usageApi Object` --shares_data_with--> `Usage Daily Aggregates Table Migration`  [INFERRED]
  frontend/src/api/gateway.ts → supabase/migrations/0006_usage_daily.sql

## Hyperedges (group relationships)
- **Auth Session Flow: AuthProvider -> useAuth -> AuthContext consumers** — authcontext_authprovider, authcontext_useauth, app_navbar, publicnav_publicnav, loginpage_loginpage [INFERRED 0.95]
- **Tenant Resolution Flow: TenantProvider -> useTenant -> tenanted components** — tenantcontext_tenantprovider, tenantcontext_usetenant, researchpage_researchpage, publicnav_publicnav [INFERRED 0.95]
- **Public Landing Suite: LandingPage, PlatformPage, PricingPage all share PublicNav + PublicFooter** — landingpage_landingpage, platformpage_platformpage, pricingpage_pricingpage, publicnav_publicnav, pricingpage_publicfooter [EXTRACTED 1.00]
- **Call Simulation Flow: Audio Recorder + Session + Train Page** — trainpage_trainpage, useaudiorecorder_useaudiorecorder, usecallsession_usecallsession [EXTRACTED 1.00]
- **Demo Limit Enforcement: UsageAPI + DemoBanner + UpgradeModal** — gateway_usageapi, demobanner_demobanner, upgrademodal_upgrademodal [INFERRED 0.85]
- **Campaign-to-Training-and-Research Flow** — campaigndetailpage_campaigndetailpage, trainpage_trainpage, usecallsession_campaigncontext [EXTRACTED 1.00]
- **JWT Claim Injection: Hook Function, Users Table, Auth Admin Grants** — migration_jwt_hook_fn, migration_users_table, migration_auth_hook_grants [EXTRACTED 1.00]
- **Usage Aggregation Pipeline: Events → pg_cron Function → Daily Aggregates** — migration_usage_events_table, migration_pg_cron_aggregate_fn, migration_usage_daily_table [EXTRACTED 1.00]
- **Demo Limit Upgrade Flow: gatewayFetch 403 → openUpgradeModal → UiStore** — gateway_gateway_fetch, ui_store_open_upgrade_modal, ui_store_use_ui_store [EXTRACTED 1.00]
- **Per-Request Auth → Tenant Resolution → Guard Enforcement Chain** — auth_plugin_authplugin, tenant_plugin_tenantplugin, guards_requiretenantconsistency [EXTRACTED 1.00]
- **AI Route: Guard + AI Call + Usage Track Pattern** — guards_requiretenantconsistency, research_researchroutes, demo_plugin_enforcedemolimit [EXTRACTED 0.95]
- **Shared Tenant Type System (Context + Plan + Limits)** — index_tenantcontext, index_demolimits, index_default_demo_limits [EXTRACTED 1.00]
- **AI Route Usage Tracking Pattern (route → chatComplete → track)** — coach_coachroutess, aiservice_chatcomplete, usageservice_track [EXTRACTED 1.00]
- **WatcherService Change Detection Pipeline (source→fingerprint→diff→analyzer→notifier)** — watcherspec_source_plugin, watcherspec_fingerprint_mechanism, watcherspec_analyzer_plugin [EXTRACTED 1.00]
- **Tenant AI Key Encryption Flow (set→encrypt→store / resolve→decrypt→use)** — tenantservice_settenantaikeys, encryption_encrypt, aiservice_resolveapikey [EXTRACTED 1.00]

## Communities (63 total, 34 thin omitted)

### Community 0 - "AI Chat Routes & Schemas"
Cohesion: 0.05
Nodes (75): campaignContextSchema, chatRoutes(), DIFFICULTY_LABELS, messageSchema, schema, coachRoutes(), schema, turnSchema (+67 more)

### Community 1 - "Tenant Admin & Prompt Matrix"
Cohesion: 0.05
Nodes (46): MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES, SYSTEM_PROMPT_META, Tab, TenantAdminPage(), TrainTab, tenantApi, trainPromptsApi (+38 more)

### Community 2 - "Campaign AI Chat Routes"
Cohesion: 0.09
Nodes (33): bodySchema, campaignChatRoutes(), campaignRoutes(), createBodySchema, updateBodySchema, Campaign, CampaignContext, CampaignIcp (+25 more)

### Community 3 - "Gateway Core & Auth Plugin"
Cohesion: 0.09
Nodes (39): authPlugin (JWT Verification Hook), buildSystemPrompt (Campaign Chat), campaignChatRoutes (/ai/campaign-chat), chatRoutes (/ai/chat), Gateway Config (Zod-validated Env), enforceDemoLimit Function, errorHandler (Fastify Plugin), FastifyRequest user/tenant Augmentation (+31 more)

### Community 4 - "Frontend API Gateway Client"
Cohesion: 0.07
Nodes (38): Prospect Behavior Matrix (call type x difficulty), aiApi Object, campaignApi Object, GatewayError Class, gatewayFetch Function, getToken Function, reportsApi Object, tenantApi Object (+30 more)

### Community 5 - "Auth & App Shell"
Cohesion: 0.09
Nodes (32): AcceptInvitePage, App Root Component, AppShell, NavBar, AuthProvider, useAuth Hook, LandingPage, NeuralCanvas (animated background) (+24 more)

### Community 6 - "Public Landing Pages"
Cohesion: 0.09
Nodes (11): LandingPage(), NeuralNode, PlatformPage(), FAQS, Plan, PLANS, PricingPage(), PublicFooter() (+3 more)

### Community 7 - "AI Service Layer"
Cohesion: 0.08
Nodes (28): chatComplete (multi-provider LLM call), Multi-Provider AI Abstraction (OpenAI/Gemini/Anthropic normalization), resolveApiKey (tenant key → platform fallback), textToSpeech (OpenAI TTS), transcribe (Whisper STT), CLAUDE.md Project Instructions (multi-tenant AI sales platform), coachRoutes (POST /ai/coach), Docker Compose Gateway Service (+20 more)

### Community 8 - "Call Simulator Feature"
Cohesion: 0.09
Nodes (20): CALL_TYPES, CARD_STYLE, DIFFICULTIES, DIFFICULTY_BORDER, INPUT_STYLE, SetupScreenProps, TrainPage(), AudioRecorderActions (+12 more)

### Community 9 - "Super Admin Dashboard"
Cohesion: 0.1
Nodes (7): NewTenantForm, PLAN_COLORS, SuperAdminPage(), SuperAdminTab, TenantUsageSummary, UsageRow, UserWithTenant

### Community 10 - "Campaign Management UI"
Cohesion: 0.13
Nodes (10): CampaignDetailPage(), CampaignsPage(), Campaign, CampaignContext, CampaignIcp, CoachingPillar, DemoLimits, SignalStrength (+2 more)

### Community 11 - "Prompt Override System"
Cohesion: 0.12
Nodes (18): Tenant Prompt Override Pattern, AssignUserModal, EditTenantModal, EditUserModal, InviteUserGlobalModal, InviteUserModal, NewTenantModal, SuperAdminPage (+10 more)

### Community 12 - "Reports & History UI"
Cohesion: 0.13
Nodes (17): CallHistoryPage, ReportCard, ReportDetail, CampaignChatPage, CampaignDetailPage, ReportPage, HoldToRecordButton, SetupScreen (+9 more)

### Community 13 - "Call Reports Feature"
Cohesion: 0.15
Nodes (7): reportsApi, ALL_CALL_TYPES, CALL_TYPE_LABELS, CallHistoryPage(), CARD_STYLE, GRADE_STYLES, CallReport

### Community 14 - "Email Generation Feature"
Cohesion: 0.19
Nodes (11): usageApi, CARD_STYLE, GeneratePage(), LocationState, FRAMEWORKS, INPUT_STYLE, Props, ProspectForm() (+3 more)

### Community 15 - "Prospect Research Feature"
Cohesion: 0.2
Nodes (10): aiApi, CARD_STYLE, INPUT_STYLE, ResearchPage(), FRAMEWORK_LABELS, Props, SignalCard(), STRENGTH_STYLES (+2 more)

### Community 16 - "Gateway HTTP Client"
Cohesion: 0.23
Nodes (8): GatewayError, gatewayFetch(), getToken(), UserProfile, UpgradeModal(), UiState, useUiStore, UsageDaily

### Community 17 - "Email Draft Preview"
Cohesion: 0.2
Nodes (6): BTN_STYLE, CARD_STYLE, EmailDraftPreview(), HEADER_STYLE, parseSequence(), Props

### Community 18 - "Post-Call Coaching UI"
Cohesion: 0.18
Nodes (7): CallSessionData, GRADE_COLORS, LocationState, PILLAR_COLORS, ReportPage(), CallType, CoachingReport

### Community 19 - "Campaign Backend Service"
Cohesion: 0.29
Nodes (7): campaignRoutes (CRUD /campaigns), createCampaign, deleteCampaign, EMPTY_CONTEXT (default campaign context), getCampaign, listCampaigns, updateCampaign

### Community 20 - "Campaign Chat UI"
Cohesion: 0.33
Nodes (3): campaignApi, CampaignChatPage(), ChatMessage

### Community 21 - "Email Generation Forms"
Cohesion: 0.4
Nodes (5): EmailDraftPreview, SequenceEmail, SingleEmail, GeneratePage, ProspectForm

### Community 22 - "Campaign Data Types"
Cohesion: 0.5
Nodes (4): Campaign Interface, CampaignContext Interface, CampaignIcp Interface, CampaignStatus Type

### Community 23 - "Call Report Types"
Cohesion: 0.5
Nodes (4): CallReport Interface, CallType Type, CoachingReport Interface, TranscriptTurn Interface

### Community 25 - "Demo Mode UX"
Cohesion: 1.0
Nodes (3): Demo Mode Enforcement Pattern, DemoBanner, UpgradeModal

## Knowledge Gaps
- **224 isolated node(s):** `queryClient`, `PUBLIC_ROUTES`, `NAV_LINKS`, `ProtectedRouteConfig`, `PROTECTED_ROUTES` (+219 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `UserRole` connect `Tenant Admin & Prompt Matrix` to `AI Chat Routes & Schemas`, `Campaign Management UI`?**
  _High betweenness centrality (0.085) - this node is a cross-community bridge._
- **Why does `AiProvider` connect `AI Chat Routes & Schemas` to `Super Admin Dashboard`, `Campaign Management UI`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Why does `hasRole()` connect `Tenant Admin & Prompt Matrix` to `AI Chat Routes & Schemas`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **What connects `queryClient`, `PUBLIC_ROUTES`, `NAV_LINKS` to the rest of the system?**
  _224 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `AI Chat Routes & Schemas` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Tenant Admin & Prompt Matrix` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Campaign AI Chat Routes` be split into smaller, more focused modules?**
  _Cohesion score 0.09 - nodes in this community are weakly interconnected._