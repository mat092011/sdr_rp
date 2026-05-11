# Graph Report - .  (2026-05-11)

## Corpus Check
- 123 files · ~0 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 825 nodes · 1565 edges · 71 communities (50 shown, 21 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 49 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Landing Page Components|Landing Page Components]]
- [[_COMMUNITY_App Shell & API Layer|App Shell & API Layer]]
- [[_COMMUNITY_Call Simulator UI|Call Simulator UI]]
- [[_COMMUNITY_DB Schema & Behavior Config|DB Schema & Behavior Config]]
- [[_COMMUNITY_Call Reports UI|Call Reports UI]]
- [[_COMMUNITY_AI Backend Routes|AI Backend Routes]]
- [[_COMMUNITY_Campaigns Feature|Campaigns Feature]]
- [[_COMMUNITY_AI Chat Prompt Engine|AI Chat Prompt Engine]]
- [[_COMMUNITY_React Query & Usage|React Query & Usage]]
- [[_COMMUNITY_Email Generation Feature|Email Generation Feature]]
- [[_COMMUNITY_AI Service Layer|AI Service Layer]]
- [[_COMMUNITY_Prompt Config & DB Auth|Prompt Config & DB Auth]]
- [[_COMMUNITY_Metric Visualizations|Metric Visualizations]]
- [[_COMMUNITY_Campaign AI Chat|Campaign AI Chat]]
- [[_COMMUNITY_Gateway Core Plugins|Gateway Core Plugins]]
- [[_COMMUNITY_Landing Page Sections|Landing Page Sections]]
- [[_COMMUNITY_API Type Definitions|API Type Definitions]]
- [[_COMMUNITY_Tenant Management UI|Tenant Management UI]]
- [[_COMMUNITY_Config & Shared Types|Config & Shared Types]]
- [[_COMMUNITY_Auth Context & Guards|Auth Context & Guards]]
- [[_COMMUNITY_Sidebar State|Sidebar State]]
- [[_COMMUNITY_Gateway Plugins & Services|Gateway Plugins & Services]]
- [[_COMMUNITY_Admin User Management|Admin User Management]]
- [[_COMMUNITY_Post-Call Report UI|Post-Call Report UI]]
- [[_COMMUNITY_Auth Login UI|Auth Login UI]]
- [[_COMMUNITY_Tenant Admin & Demo Mode|Tenant Admin & Demo Mode]]
- [[_COMMUNITY_Tenant Service|Tenant Service]]
- [[_COMMUNITY_Auth Flow Pages|Auth Flow Pages]]
- [[_COMMUNITY_Train Prompt Management|Train Prompt Management]]
- [[_COMMUNITY_Gateway Bootstrap|Gateway Bootstrap]]
- [[_COMMUNITY_Score Meters|Score Meters]]
- [[_COMMUNITY_Super Admin Dashboard|Super Admin Dashboard]]
- [[_COMMUNITY_Tenant Context|Tenant Context]]
- [[_COMMUNITY_Dev Infrastructure|Dev Infrastructure]]
- [[_COMMUNITY_Upgrade Modal & UI Store|Upgrade Modal & UI Store]]
- [[_COMMUNITY_Admin Tenant Tabs|Admin Tenant Tabs]]
- [[_COMMUNITY_Auth Forms|Auth Forms]]
- [[_COMMUNITY_Usage Aggregation|Usage Aggregation]]
- [[_COMMUNITY_Vite Env Types|Vite Env Types]]
- [[_COMMUNITY_App Entry Point|App Entry Point]]
- [[_COMMUNITY_Admin Prompt Editor|Admin Prompt Editor]]
- [[_COMMUNITY_Admin Users Tab|Admin Users Tab]]
- [[_COMMUNITY_Campaign Pages|Campaign Pages]]
- [[_COMMUNITY_Campaign Types|Campaign Types]]
- [[_COMMUNITY_Campaign Messages|Campaign Messages]]
- [[_COMMUNITY_Brand Identity|Brand Identity]]
- [[_COMMUNITY_CSS Config|CSS Config]]
- [[_COMMUNITY_Auth Recovery Pages|Auth Recovery Pages]]
- [[_COMMUNITY_Landing Admin Demo|Landing Admin Demo]]
- [[_COMMUNITY_Prospect Research Feature|Prospect Research Feature]]
- [[_COMMUNITY_Gateway Types|Gateway Types]]
- [[_COMMUNITY_Docker Services|Docker Services]]
- [[_COMMUNITY_Admin Usage Tab|Admin Usage Tab]]
- [[_COMMUNITY_Campaign Context Field|Campaign Context Field]]
- [[_COMMUNITY_Campaign Tags Field|Campaign Tags Field]]
- [[_COMMUNITY_Landing Page Root|Landing Page Root]]
- [[_COMMUNITY_Landing Pricing Page|Landing Pricing Page]]
- [[_COMMUNITY_Landing CapBadge|Landing CapBadge]]
- [[_COMMUNITY_Landing Footer|Landing Footer]]
- [[_COMMUNITY_Landing TrustedBy|Landing TrustedBy]]
- [[_COMMUNITY_Profile Section|Profile Section]]
- [[_COMMUNITY_Frontend Supabase Lib|Frontend Supabase Lib]]
- [[_COMMUNITY_Frontend UI Store|Frontend UI Store]]
- [[_COMMUNITY_Gateway ESLint|Gateway ESLint]]
- [[_COMMUNITY_Docker Compose|Docker Compose]]

## God Nodes (most connected - your core abstractions)
1. `useTenant()` - 23 edges
2. `useAuth()` - 19 edges
3. `createAppError()` - 19 edges
4. `Migration 0012: train_prompts_matrix` - 18 edges
5. `tenantApi` - 15 edges
6. `supabaseAdmin` - 14 edges
7. `Reveal()` - 13 edges
8. `requireTenantConsistency()` - 13 edges
9. `Gateway API Client` - 13 edges
10. `Gateway Server Entry (Fastify)` - 13 edges

## Surprising Connections (you probably didn't know these)
- `Frontend Shared Types` --shares_data_with--> `Tenant Plugin (onRequest hook)`  [INFERRED]
  frontend/src/types/index.ts → gateway/src/plugins/tenant.plugin.ts
- `Campaign Service` --calls--> `DB Table: tenants`  [INFERRED]
  gateway/src/services/campaign.service.ts → supabase/migrations/0001_tenants.sql
- `FeatureRow` --semantically_similar_to--> `GenerateMock`  [INFERRED] [semantically similar]
  frontend/src/features/landing/components/FeatureRow.tsx → frontend/src/features/landing/components/GenerateMock.tsx
- `FeatureRow` --semantically_similar_to--> `ResearchMock`  [INFERRED] [semantically similar]
  frontend/src/features/landing/components/FeatureRow.tsx → frontend/src/features/landing/components/ResearchMock.tsx
- `FeatureRow` --semantically_similar_to--> `TrainMock`  [INFERRED] [semantically similar]
  frontend/src/features/landing/components/FeatureRow.tsx → frontend/src/features/landing/components/TrainMock.tsx

## Hyperedges (group relationships)
- **Docker Development Environment (Gateway + Frontend)** — compose_gateway_service, compose_frontend_service, compose_supabase_external [EXTRACTED 0.90]

## Communities (71 total, 21 thin omitted)

### Community 0 - "Landing Page Components"
Cohesion: 0.07
Nodes (30): AdminMock(), CapBadge(), Counter(), FAQItem(), FeatureCard(), FeatureRow(), FeaturesSection(), FinalCTASection() (+22 more)

### Community 1 - "App Shell & API Layer"
Cohesion: 0.06
Nodes (56): Gateway API Client, aiApi (gateway), reportsApi (gateway), usageApi (gateway), AppHeader Layout Component, AppShell Provider Nesting Pattern, AppSidebar Layout Component, App (Root Component) (+48 more)

### Community 2 - "Call Simulator UI"
Cohesion: 0.06
Nodes (41): aiApi, HoldToRecordButton(), CALL_TYPES, CARD_STYLE, DIFFICULTIES, DIFFICULTY_BORDER, INPUT_STYLE, SetupScreen() (+33 more)

### Community 3 - "DB Schema & Behavior Config"
Cohesion: 0.07
Nodes (36): Column: tenants.about, Column: users.about_me, Concept: Call Behavior Matrix, RLS Policy: users_own_campaigns, RLS Policy: train_prompts_tenant_read, Concept: WARMTH_DELTA Scoring, Migration 0010: about_fields, Migration 0011: train_prompts (+28 more)

### Community 4 - "Call Reports UI"
Cohesion: 0.09
Nodes (19): reportsApi, CALL_TYPE_LABELS, CallHistorySection(), GRADE_STYLES, GRADE_STYLES, GradeBadge(), PillarBar(), CALL_TYPE_LABELS (+11 more)

### Community 5 - "AI Backend Routes"
Cohesion: 0.14
Nodes (18): coachRoutes(), schema, turnSchema, FRAMEWORK_PROMPTS, generateEmailsRoutes(), schema, researchRoutes(), schema (+10 more)

### Community 6 - "Campaigns Feature"
Cohesion: 0.12
Nodes (13): campaignApi, CampaignChatPage(), ChatMessage, CampaignDetailPage(), CampaignsPage(), AssistantMessage(), CampaignCard(), ContextField() (+5 more)

### Community 7 - "AI Chat Prompt Engine"
Cohesion: 0.13
Nodes (20): buildChatPromptParts(), campaignContextSchema, chatRoutes(), DIFFICULTY_LABELS, messageSchema, schema, deleteTenantPromptDefault(), deleteTenantPromptOverride() (+12 more)

### Community 8 - "React Query & Usage"
Cohesion: 0.14
Nodes (13): usageApi, ADMIN_LIVE_QUERY, STATIC_QUERY, USER_CONTENT_QUERY, qk, AssignUserModal(), InviteUserGlobalModal(), TenantUsageSummary (+5 more)

### Community 9 - "Email Generation Feature"
Cohesion: 0.12
Nodes (15): BTN_STYLE, CARD_STYLE, EmailDraftPreview(), HEADER_STYLE, parseSequence(), Props, CARD_STYLE, LocationState (+7 more)

### Community 10 - "AI Service Layer"
Cohesion: 0.13
Nodes (20): chat, chatComplete(), ChatMessage, chatMessages, ChatStreamEvent, client, genAI, genModel (+12 more)

### Community 11 - "Prompt Config & DB Auth"
Cohesion: 0.12
Nodes (22): PROMPT_KEYS (authoritative list), resolveApiKey (tenant key в†’ platform fallback), DB Auth Hook Grants, DB Table: call_reports, DB Function: custom_access_token_hook, pg_cron: aggregate_usage_hourly, DB Table: tenant_ai_keys, DB Table: tenants (+14 more)

### Community 12 - "Metric Visualizations"
Cohesion: 0.15
Nodes (15): CircleGoalMeter(), FeatureCardProps, IconBriefcase(), IconEnvelope(), IconPhone(), IconSearch(), DEFAULT_GOALS, GoalModal() (+7 more)

### Community 13 - "Campaign AI Chat"
Cohesion: 0.16
Nodes (16): bodySchema, campaignChatRoutes(), campaignRoutes(), createBodySchema, updateBodySchema, Campaign, CampaignContext, CampaignIcp (+8 more)

### Community 14 - "Gateway Core Plugins"
Cohesion: 0.18
Nodes (15): authPlugin, errorHandler, requireRole(), requireSameTenant(), healthRoutes(), fastify, adminUserRoutes(), aiKeyRoutes() (+7 more)

### Community 15 - "Landing Page Sections"
Cohesion: 0.11
Nodes (20): CapBadge, Counter, FAQItem, FeatureCard, FeatureRow, FeaturesSection, FinalCTASection, GenerateMock (+12 more)

### Community 16 - "API Type Definitions"
Cohesion: 0.15
Nodes (16): ChatRequestBody, ChatStreamEvent, GatewayError, gatewayFetch(), getToken(), UserProfile, EditUserModal(), CampaignContext (+8 more)

### Community 17 - "Tenant Management UI"
Cohesion: 0.2
Nodes (12): tenantApi, EditTenantModal(), NewTenantForm, NewTenantModal(), PLAN_COLORS, PlanBadge(), StatusBadge(), TenantAiKeysModal() (+4 more)

### Community 18 - "Config & Shared Types"
Cohesion: 0.22
Nodes (19): Frontend Shared Types, Gateway Config (Zod-validated Env), Role Hierarchy & Guards Lib, Gateway Supabase Admin Client, Auth Plugin (JWT + JWKS), Demo Limit Enforcer, Global Error Handler Plugin, Route Guards (requireRole, requireSameTenant, requireTenantConsistency) (+11 more)

### Community 19 - "Auth Context & Guards"
Cohesion: 0.15
Nodes (14): Props, ProtectedRoute(), AuthContext, AuthContextValue, AuthProvider(), useAuth(), dropdownItemStyle, NAV_LINKS (+6 more)

### Community 20 - "Sidebar State"
Cohesion: 0.16
Nodes (12): SidebarContext, SidebarContextValue, SidebarProvider(), useSidebar(), AppSidebar(), HIDE_CHROME_PATHS, SIDEBAR_MAIN, AppShellInner() (+4 more)

### Community 21 - "Gateway Plugins & Services"
Cohesion: 0.16
Nodes (13): tenantPlugin, TrackParams, FastifyRequest, AiResponse, AppError, DEFAULT_DEMO_LIMITS, DemoLimits, EventType (+5 more)

### Community 22 - "Admin User Management"
Cohesion: 0.21
Nodes (11): Tab, InviteModal(), RoleBadge(), Props, RoleRoute(), TrainPromptsTab(), assignableRoles(), canEditUser() (+3 more)

### Community 23 - "Post-Call Report UI"
Cohesion: 0.15
Nodes (17): CallHistoryPage, GradeBadge Component, OverallGauge Component, PillarBar Component, ReportCard Component, ReportDetail Component, ReportPage, ScoreBar Component (+9 more)

### Community 24 - "Auth Login UI"
Cohesion: 0.16
Nodes (11): LoginPage(), Tab, ForgotPasswordForm(), ForgotPasswordFormProps, LoginTabs(), LoginTabsProps, Tab, MagicLinkForm() (+3 more)

### Community 25 - "Tenant Admin & Demo Mode"
Cohesion: 0.17
Nodes (12): TenantAdminPage(), DemoBanner(), useTenant(), GeneratePage(), CARD_STYLE, INPUT_STYLE, ResearchPage(), FRAMEWORK_LABELS (+4 more)

### Community 26 - "Tenant Service"
Cohesion: 0.28
Nodes (14): assignOrphanedUser(), createTenant(), CreateTenantParams, getTenantAiKeyStatus(), inviteUser(), listAllUsers(), listTenants(), listTenantUsers() (+6 more)

### Community 27 - "Auth Flow Pages"
Cohesion: 0.2
Nodes (8): AcceptInvitePage(), ResetPasswordPage(), Field(), Section(), supabase, supabaseAnonKey, supabaseUrl, ProfilePage()

### Community 28 - "Train Prompt Management"
Cohesion: 0.27
Nodes (8): trainPromptsApi, GlobalTab, MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES, MatrixCellEditor(), PromptEditor(), SYSTEM_PROMPT_META, TrainTab

### Community 29 - "Gateway Bootstrap"
Cohesion: 0.23
Nodes (7): supabaseAdmin, JWKS, DbCallReport, reportsRoutes(), Config, configSchema, parsed

### Community 30 - "Score Meters"
Cohesion: 0.19
Nodes (9): GRADE_COLORS, OverallGauge(), ScoreBar(), TalkRatioBar(), CallSessionData, LocationState, PILLAR_COLORS, ReportPage() (+1 more)

### Community 31 - "Super Admin Dashboard"
Cohesion: 0.18
Nodes (7): SuperAdminPage(), SuperAdminTab, GlobalPromptsTab(), TenantsTab(), UsersTab(), client, { listTenantsMock, listAllUsersMock, getAdminUsageMock }

### Community 32 - "Tenant Context"
Cohesion: 0.2
Nodes (7): userApi, TenantContext, TenantContextValue, TenantProvider(), client, Consumer(), { getMeMock, tenantGetMeMock, useAuthMock }

### Community 33 - "Dev Infrastructure"
Cohesion: 0.32
Nodes (8): Frontend Docker Service, Gateway Docker Service, Supabase (External CLI-managed), Favicon SVG (Network Graph Icon), Google Fonts (Inter, Outfit, Share Tech Mono), React Entry Script (main.tsx), Neurobound Brand Identity, Frontend HTML Entry Point

### Community 34 - "Upgrade Modal & UI Store"
Cohesion: 0.6
Nodes (3): UpgradeModal(), UiState, useUiStore

### Community 35 - "Admin Tenant Tabs"
Cohesion: 0.4
Nodes (5): NewTenantModal, Shared Badges (PlanBadge, StatusBadge), TenantAiKeysModal, TenantsTab, TenantUsersModal

### Community 36 - "Auth Forms"
Cohesion: 0.4
Nodes (5): ForgotPasswordForm, LoginPage, LoginTabs, MagicLinkForm, PasswordForm

### Community 37 - "Usage Aggregation"
Cohesion: 0.67
Nodes (4): Concept: pg_cron Usage Aggregation, Script: aggregate_usage_now.sql, DB Table: usage_daily, DB Table: usage_events

### Community 40 - "Admin Prompt Editor"
Cohesion: 1.0
Nodes (3): MatrixCellEditor, PromptEditor, TrainPromptsTab

### Community 41 - "Admin Users Tab"
Cohesion: 0.67
Nodes (3): InviteUserGlobalModal, RoleBadge, UsersTab

### Community 42 - "Campaign Pages"
Cohesion: 0.67
Nodes (3): CampaignChatPage, CampaignDetailPage, CampaignsPage

### Community 43 - "Campaign Types"
Cohesion: 1.0
Nodes (3): CampaignCard Component, StatusBadge Component, Campaign Type

### Community 44 - "Campaign Messages"
Cohesion: 0.67
Nodes (3): AssistantMessage Component, SummaryView Component, UserMessage Component

### Community 45 - "Brand Identity"
Cohesion: 0.67
Nodes (3): App Brand: Neurobound, Frontend: favicon.svg, Frontend: index.html

## Knowledge Gaps
- **264 isolated node(s):** `queryClient`, `ProtectedRouteConfig`, `PROTECTED_ROUTES`, `HIDE_CHROME_PATHS`, `_h` (+259 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `UserRole` connect `Admin User Management` to `Tenant Context`, `AI Backend Routes`, `Gateway Core Plugins`, `API Type Definitions`, `Sidebar State`, `Gateway Plugins & Services`, `Gateway Bootstrap`?**
  _High betweenness centrality (0.113) - this node is a cross-community bridge._
- **Why does `AiProvider` connect `Tenant Management UI` to `API Type Definitions`, `AI Service Layer`, `Gateway Plugins & Services`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Why does `CampaignStatus` connect `Campaign AI Chat` to `API Type Definitions`, `Gateway Plugins & Services`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **What connects `queryClient`, `ProtectedRouteConfig`, `PROTECTED_ROUTES` to the rest of the system?**
  _264 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Landing Page Components` be split into smaller, more focused modules?**
  _Cohesion score 0.07 - nodes in this community are weakly interconnected._
- **Should `App Shell & API Layer` be split into smaller, more focused modules?**
  _Cohesion score 0.06 - nodes in this community are weakly interconnected._
- **Should `Call Simulator UI` be split into smaller, more focused modules?**
  _Cohesion score 0.06 - nodes in this community are weakly interconnected._