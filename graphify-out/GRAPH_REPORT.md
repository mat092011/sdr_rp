# Graph Report - .  (2026-05-11)

## Corpus Check
- 167 files · ~62,861 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 744 nodes · 1406 edges · 58 communities (37 shown, 21 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 45 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_AI Chat + Train Routes|AI Chat + Train Routes]]
- [[_COMMUNITY_Admin + Gateway Core|Admin + Gateway Core]]
- [[_COMMUNITY_Landing Page Components|Landing Page Components]]
- [[_COMMUNITY_DB Schema + Prompt Concepts|DB Schema + Prompt Concepts]]
- [[_COMMUNITY_Report + Scoring UI|Report + Scoring UI]]
- [[_COMMUNITY_Frontend API Client Layer|Frontend API Client Layer]]
- [[_COMMUNITY_Call Simulator UI|Call Simulator UI]]
- [[_COMMUNITY_App Shell Layout|App Shell Layout]]
- [[_COMMUNITY_Campaign Feature|Campaign Feature]]
- [[_COMMUNITY_User Auth + Routing|User Auth + Routing]]
- [[_COMMUNITY_Prompt System + AI Keys|Prompt System + AI Keys]]
- [[_COMMUNITY_Dashboard UI|Dashboard UI]]
- [[_COMMUNITY_Campaign Chat AI Route|Campaign Chat AI Route]]
- [[_COMMUNITY_Landing Marketing Components|Landing Marketing Components]]
- [[_COMMUNITY_Encryption + Tenant Service|Encryption + Tenant Service]]
- [[_COMMUNITY_Types + Config Layer|Types + Config Layer]]
- [[_COMMUNITY_Admin Pages|Admin Pages]]
- [[_COMMUNITY_Call Report UI|Call Report UI]]
- [[_COMMUNITY_Auth Login Flow|Auth Login Flow]]
- [[_COMMUNITY_Auth Invite + Reset|Auth Invite + Reset]]
- [[_COMMUNITY_User Management Modals|User Management Modals]]
- [[_COMMUNITY_Train Prompts Admin|Train Prompts Admin]]
- [[_COMMUNITY_Sidebar Context|Sidebar Context]]
- [[_COMMUNITY_Upgrade Modal + UI Store|Upgrade Modal + UI Store]]
- [[_COMMUNITY_Tenant Admin Modals|Tenant Admin Modals]]
- [[_COMMUNITY_Auth Form Components|Auth Form Components]]
- [[_COMMUNITY_Usage Aggregation (pg_cron)|Usage Aggregation (pg_cron)]]
- [[_COMMUNITY_Vite Env Types|Vite Env Types]]
- [[_COMMUNITY_App Entry Point|App Entry Point]]
- [[_COMMUNITY_Prompt Matrix Editor|Prompt Matrix Editor]]
- [[_COMMUNITY_User Role Components|User Role Components]]
- [[_COMMUNITY_Campaign Pages|Campaign Pages]]
- [[_COMMUNITY_Campaign Message Components|Campaign Message Components]]
- [[_COMMUNITY_Campaign Card + Status|Campaign Card + Status]]
- [[_COMMUNITY_App Brand + HTML|App Brand + HTML]]
- [[_COMMUNITY_Build Config|Build Config]]
- [[_COMMUNITY_Auth Password Pages|Auth Password Pages]]
- [[_COMMUNITY_Platform Landing Mock|Platform Landing Mock]]
- [[_COMMUNITY_Research Feature|Research Feature]]
- [[_COMMUNITY_Gateway Types|Gateway Types]]
- [[_COMMUNITY_Docker Services|Docker Services]]
- [[_COMMUNITY_Usage Tab|Usage Tab]]
- [[_COMMUNITY_Campaign Context Field|Campaign Context Field]]
- [[_COMMUNITY_Campaign Tags Field|Campaign Tags Field]]
- [[_COMMUNITY_Landing Page|Landing Page]]
- [[_COMMUNITY_Pricing Page|Pricing Page]]
- [[_COMMUNITY_Cap Badge|Cap Badge]]
- [[_COMMUNITY_Public Footer|Public Footer]]
- [[_COMMUNITY_Trusted By Section|Trusted By Section]]
- [[_COMMUNITY_Profile Section|Profile Section]]
- [[_COMMUNITY_Frontend Supabase Client|Frontend Supabase Client]]
- [[_COMMUNITY_UI Store (Zustand)|UI Store (Zustand)]]
- [[_COMMUNITY_Gateway ESLint|Gateway ESLint]]
- [[_COMMUNITY_Docker Compose|Docker Compose]]

## God Nodes (most connected - your core abstractions)
1. `useTenant()` - 21 edges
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
- `GenerateMock` --semantically_similar_to--> `FeatureRow`  [INFERRED] [semantically similar]
  frontend/src/features/landing/components/GenerateMock.tsx → frontend/src/features/landing/components/FeatureRow.tsx
- `ResearchMock` --semantically_similar_to--> `FeatureRow`  [INFERRED] [semantically similar]
  frontend/src/features/landing/components/ResearchMock.tsx → frontend/src/features/landing/components/FeatureRow.tsx
- `TrainMock` --semantically_similar_to--> `FeatureRow`  [INFERRED] [semantically similar]
  frontend/src/features/landing/components/TrainMock.tsx → frontend/src/features/landing/components/FeatureRow.tsx

## Hyperedges (group relationships)
- **Authentication Gating Components** — protected_route, role_route, auth_context, tenant_context [INFERRED 0.95]
- **React Context Provider Stack** — auth_context, tenant_context, sidebar_context, app_tsx [EXTRACTED 1.00]
- **Demo Mode UI Enforcement** — demo_banner, upgrade_modal, gateway_ts, demo_mode_pattern [INFERRED 0.95]
- **Admin Mutation Modals** — assign_user_modal, edit_tenant_modal, edit_user_modal, invite_modal, gateway_ts [EXTRACTED 1.00]
- **App Shell Chrome Components** — app_header, app_sidebar, demo_banner, sidebar_context [INFERRED 0.90]

## Communities (58 total, 21 thin omitted)

### Community 0 - "AI Chat + Train Routes"
Cohesion: 0.05
Nodes (75): campaignContextSchema, chatRoutes(), DIFFICULTY_LABELS, messageSchema, schema, coachRoutes(), schema, turnSchema (+67 more)

### Community 1 - "Admin + Gateway Core"
Cohesion: 0.05
Nodes (63): SuperAdminTab, GatewayError, gatewayFetch(), getToken(), reportsApi, tenantApi, usageApi, UserProfile (+55 more)

### Community 2 - "Landing Page Components"
Cohesion: 0.07
Nodes (30): AdminMock(), CapBadge(), Counter(), FAQItem(), FeatureCard(), FeatureRow(), FeaturesSection(), FinalCTASection() (+22 more)

### Community 3 - "DB Schema + Prompt Concepts"
Cohesion: 0.07
Nodes (36): Column: tenants.about, Column: users.about_me, Concept: Call Behavior Matrix, RLS Policy: users_own_campaigns, RLS Policy: train_prompts_tenant_read, Concept: WARMTH_DELTA Scoring, Migration 0010: about_fields, Migration 0011: train_prompts (+28 more)

### Community 4 - "Report + Scoring UI"
Cohesion: 0.07
Nodes (24): aiApi, GRADE_COLORS, OverallGauge(), ScoreBar(), TalkRatioBar(), BTN_STYLE, CARD_STYLE, EmailDraftPreview() (+16 more)

### Community 5 - "Frontend API Client Layer"
Cohesion: 0.08
Nodes (30): Gateway API Client, aiApi (gateway), reportsApi (gateway), usageApi (gateway), AuthContext, TenantContext, CallHistorySection Component, CircleGoalMeter Component (+22 more)

### Community 6 - "Call Simulator UI"
Cohesion: 0.1
Nodes (22): HoldToRecordButton(), CALL_TYPES, CARD_STYLE, DIFFICULTIES, DIFFICULTY_BORDER, INPUT_STYLE, SetupScreen(), SetupScreenProps (+14 more)

### Community 7 - "App Shell Layout"
Cohesion: 0.15
Nodes (26): AppHeader Layout Component, AppShell Provider Nesting Pattern, AppSidebar Layout Component, App (Root Component), AssignUserModal Component, AuthContext, DemoBanner Component, Demo Mode Enforcement Pattern (+18 more)

### Community 8 - "Campaign Feature"
Cohesion: 0.12
Nodes (13): campaignApi, CampaignChatPage(), ChatMessage, CampaignDetailPage(), CampaignsPage(), AssistantMessage(), CampaignCard(), ContextField() (+5 more)

### Community 9 - "User Auth + Routing"
Cohesion: 0.13
Nodes (18): userApi, Props, ProtectedRoute(), AuthContext, AuthContextValue, AuthProvider(), useAuth(), TenantContext (+10 more)

### Community 10 - "Prompt System + AI Keys"
Cohesion: 0.12
Nodes (22): PROMPT_KEYS (authoritative list), resolveApiKey (tenant key в†’ platform fallback), DB Auth Hook Grants, DB Table: call_reports, DB Function: custom_access_token_hook, pg_cron: aggregate_usage_hourly, DB Table: tenant_ai_keys, DB Table: tenants (+14 more)

### Community 11 - "Dashboard UI"
Cohesion: 0.15
Nodes (15): CircleGoalMeter(), FeatureCardProps, IconBriefcase(), IconEnvelope(), IconPhone(), IconSearch(), DEFAULT_GOALS, GoalModal() (+7 more)

### Community 12 - "Campaign Chat AI Route"
Cohesion: 0.16
Nodes (16): bodySchema, campaignChatRoutes(), campaignRoutes(), createBodySchema, updateBodySchema, Campaign, CampaignContext, CampaignIcp (+8 more)

### Community 13 - "Landing Marketing Components"
Cohesion: 0.11
Nodes (20): CapBadge, Counter, FAQItem, FeatureCard, FeatureRow, FeaturesSection, FinalCTASection, GenerateMock (+12 more)

### Community 14 - "Encryption + Tenant Service"
Cohesion: 0.22
Nodes (17): decrypt(), encrypt(), getKey(), assignOrphanedUser(), createTenant(), CreateTenantParams, getTenantAiKeyStatus(), inviteUser() (+9 more)

### Community 15 - "Types + Config Layer"
Cohesion: 0.22
Nodes (19): Frontend Shared Types, Gateway Config (Zod-validated Env), Role Hierarchy & Guards Lib, Gateway Supabase Admin Client, Auth Plugin (JWT + JWKS), Demo Limit Enforcer, Global Error Handler Plugin, Route Guards (requireRole, requireSameTenant, requireTenantConsistency) (+11 more)

### Community 16 - "Admin Pages"
Cohesion: 0.18
Nodes (12): SuperAdminPage(), TenantAdminPage(), DemoBanner(), Props, RoleRoute(), useTenant(), GeneratePage(), ResearchPage() (+4 more)

### Community 17 - "Call Report UI"
Cohesion: 0.15
Nodes (17): CallHistoryPage, GradeBadge Component, OverallGauge Component, PillarBar Component, ReportCard Component, ReportDetail Component, ReportPage, ScoreBar Component (+9 more)

### Community 18 - "Auth Login Flow"
Cohesion: 0.16
Nodes (11): LoginPage(), Tab, ForgotPasswordForm(), ForgotPasswordFormProps, LoginTabs(), LoginTabsProps, Tab, MagicLinkForm() (+3 more)

### Community 19 - "Auth Invite + Reset"
Cohesion: 0.2
Nodes (8): AcceptInvitePage(), ResetPasswordPage(), Field(), Section(), supabase, supabaseAnonKey, supabaseUrl, ProfilePage()

### Community 20 - "User Management Modals"
Cohesion: 0.28
Nodes (8): Tab, InviteModal(), RoleBadge(), assignableRoles(), canEditUser(), hasRole(), HIERARCHY, UserRole

### Community 21 - "Train Prompts Admin"
Cohesion: 0.31
Nodes (8): trainPromptsApi, MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES, MatrixCellEditor(), PromptEditor(), SYSTEM_PROMPT_META, TrainPromptsTab(), TrainTab

### Community 22 - "Sidebar Context"
Cohesion: 0.22
Nodes (8): SidebarContext, SidebarContextValue, SidebarProvider(), useSidebar(), AppSidebar(), HIDE_CHROME_PATHS, SIDEBAR_MAIN, AppShellInner()

### Community 23 - "Upgrade Modal + UI Store"
Cohesion: 0.6
Nodes (3): UpgradeModal(), UiState, useUiStore

### Community 24 - "Tenant Admin Modals"
Cohesion: 0.4
Nodes (5): NewTenantModal, Shared Badges (PlanBadge, StatusBadge), TenantAiKeysModal, TenantsTab, TenantUsersModal

### Community 25 - "Auth Form Components"
Cohesion: 0.4
Nodes (5): ForgotPasswordForm, LoginPage, LoginTabs, MagicLinkForm, PasswordForm

### Community 26 - "Usage Aggregation (pg_cron)"
Cohesion: 0.67
Nodes (4): Concept: pg_cron Usage Aggregation, Script: aggregate_usage_now.sql, DB Table: usage_daily, DB Table: usage_events

### Community 29 - "Prompt Matrix Editor"
Cohesion: 1.0
Nodes (3): MatrixCellEditor, PromptEditor, TrainPromptsTab

### Community 30 - "User Role Components"
Cohesion: 0.67
Nodes (3): InviteUserGlobalModal, RoleBadge, UsersTab

### Community 31 - "Campaign Pages"
Cohesion: 0.67
Nodes (3): CampaignChatPage, CampaignDetailPage, CampaignsPage

### Community 32 - "Campaign Message Components"
Cohesion: 0.67
Nodes (3): AssistantMessage Component, SummaryView Component, UserMessage Component

### Community 33 - "Campaign Card + Status"
Cohesion: 1.0
Nodes (3): CampaignCard Component, StatusBadge Component, Campaign Type

### Community 34 - "App Brand + HTML"
Cohesion: 0.67
Nodes (3): App Brand: Neurobound, Frontend: favicon.svg, Frontend: index.html

## Knowledge Gaps
- **232 isolated node(s):** `queryClient`, `ProtectedRouteConfig`, `PROTECTED_ROUTES`, `HIDE_CHROME_PATHS`, `_h` (+227 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `UserRole` connect `User Management Modals` to `Admin Pages`, `User Auth + Routing`, `Admin + Gateway Core`, `AI Chat + Train Routes`?**
  _High betweenness centrality (0.112) - this node is a cross-community bridge._
- **Why does `AiProvider` connect `Admin + Gateway Core` to `AI Chat + Train Routes`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Why does `CampaignStatus` connect `Campaign Chat AI Route` to `AI Chat + Train Routes`, `Admin + Gateway Core`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **What connects `queryClient`, `ProtectedRouteConfig`, `PROTECTED_ROUTES` to the rest of the system?**
  _232 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `AI Chat + Train Routes` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Admin + Gateway Core` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Landing Page Components` be split into smaller, more focused modules?**
  _Cohesion score 0.07 - nodes in this community are weakly interconnected._