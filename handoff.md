# Handoff: Campaigns as the central product entity

## Контекст задачи

Цель: сделать «Кампании» центральной сущностью продукта. Каждая кампания —
это проект, объединяющий research цели, тренировку звонков и генерацию писем
в едином контексте. Все три фичи остаются работать standalone (для быстрой
тренировки и одноразовых задач), но получают полное преимущество, когда
запускаются внутри кампании.

### Что было до изменений
- `campaigns` таблица существовала, но создание шло через длинный AI-чат для
  сбора стратегии (продукт, ICP, тон…).
- `call_reports` не имели FK на `campaigns` — нельзя было запросить
  «все звонки для кампании X».
- Research результаты и сгенерированные emails были эфемерными — не сохранялись.
- Главный Dashboard трактовал Campaigns как просто ещё одну плитку в Quick links.

### Что стало
- Создание кампании: target company + goal → research выполняется автоматически
  и сохраняется → перейти в кампанию → внутри тренироваться / писать письма.
- AI-чат остался, но как опциональный «Refine context with AI».
- Звонки/research/emails привязаны к кампании через FK.
- Dashboard: секция «Активные кампании» наверху + кнопка «История кампаний».
- В общей истории звонков (`/reports`) — фиолетовый бейдж с именем кампании.

## Архитектурные решения (зафиксировано с пользователем)

| Вопрос | Решение |
|---|---|
| AI strategy chat при создании | Опциональный после research (кнопка «Refine with AI») |
| Жизненный цикл | Добавить `completed`. Финал: `draft → confirmed → active → completed` |
| Хранение research | Один primary + history (отдельная таблица `campaign_research`) |
| Сохранение emails | Только сгенерированные внутри кампании (отдельная таблица `campaign_emails`) |

Plan-файл: `/Users/artem/.claude/plans/purring-swimming-yeti.md`

## Изменённые/новые файлы

### Backend (миграции)

Все новые миграции в `supabase/migrations/`, нумерация после `0015`:

- **`0016_call_reports_campaign_link.sql`** — `ALTER TABLE call_reports ADD COLUMN
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL` + partial index.
- **`0017_campaigns_completed_status.sql`** — drop+recreate CHECK constraint:
  `('draft','confirmed','active','completed')`.
- **`0018_campaign_research.sql`** — новая таблица + RLS + unique partial index
  на `is_primary`. Сразу удаляет неиспользуемые `campaigns.research_data` и
  `campaigns.research_triggered_at`.
- **`0019_campaign_emails.sql`** — новая таблица + RLS + index.

### Backend (gateway)

- **`gateway/src/types/index.ts`** — `CampaignStatus` + `'completed'`,
  типы `CampaignResearchEntry`, `CampaignEmail`, `UsageEventMetadata.campaignId`.
- **`gateway/src/services/campaign.service.ts`** — удалены поля
  `researchData`/`researchTriggeredAt` из `Campaign` и `updateCampaign`.
  Новые helpers: `saveCampaignResearch`, `listCampaignResearch`,
  `saveCampaignEmail`, `listCampaignEmails`, `listCampaignReports`.
- **`gateway/src/routes/campaigns/index.ts`** — `status: 'completed'` в PATCH
  zod-схеме; 3 новых GET endpoint: `/campaigns/:id/research`,
  `/campaigns/:id/emails`, `/campaigns/:id/reports`.
- **`gateway/src/routes/ai/research.ts`** — после успеха, если есть
  `campaignId`, демотит существующий primary и вставляет новый.
- **`gateway/src/routes/ai/coach.ts`** — принимает `campaignId` в body,
  пишет в `call_reports.campaign_id`.
- **`gateway/src/routes/ai/chat.ts`** — `campaignId` в body schema, прокидывает
  в `usage_events.metadata` (для аналитики; FK на usage_events не добавляли).
- **`gateway/src/routes/ai/generate-emails.ts`** — если `campaignId`,
  вставляет в `campaign_emails`.
- **`gateway/src/routes/reports/index.ts`** — JOIN с `campaigns(id,name)`
  в `/reports` и `/reports/:id`. Возвращает `campaign: {id,name}|null`.

### Frontend (типы и API)

- **`frontend/src/types/index.ts`** — `CampaignStatus + 'completed'`,
  `CallReport.campaignId?` и `CallReport.campaign?`, новые типы
  `CampaignResearchEntry`, `CampaignEmail`. Удалены `Campaign.researchData`,
  `Campaign.researchTriggeredAt`.
- **`frontend/src/api/gateway.ts`** — расширен `campaignApi`:
  `.complete()`, `.reopen()`, `.getResearch()`, `.getEmails()`,
  `.getReports()`. `aiApi.coach` принимает `campaignId` и `language`.
  `ChatRequestBody.campaignId` для chat/stream.

### Frontend (UI)

- **`frontend/src/features/campaigns/CampaignsPage.tsx`** — полностью
  переписана: tabs Active/History (через `?tab=` query), встроенный
  `CreateCampaignWizard` (single-page, 4 состояния: inputs → creating
  → done → error). Wizard создаёт campaign POST'ом, затем вызывает
  `aiApi.research({campaignId})` — research сохраняется в `campaign_research`
  как primary. Поддерживает `?new=1` для автооткрытия с Dashboard.
- **`frontend/src/features/campaigns/CampaignDetailPage.tsx`** — добавлены:
  3 mini-dashboard tiles (calls/emails/latest grade), action tiles
  (Find prospects / Practice / Generate email), Research panel (primary +
  collapsible history), Calls list (через `HistoryCard`), Saved emails,
  банер «Refine with AI» (показывается если нет summary), кнопки
  «Mark as complete» / «Reopen». StatusBadge в шапке.
- **`frontend/src/features/campaigns/components/StatusBadge.tsx`** — i18n
  через `t('status.*')`, добавлен фиолетовый стиль для `completed`.
- **`frontend/src/features/campaigns/components/CampaignCard.tsx`** —
  `onDelete` сделан optional (Dashboard не показывает Delete). CTA-текст
  через i18n `card.continueBuilding` / `card.viewCampaign`. Логика:
  chat только если статус draft и нет summary.
- **`frontend/src/features/dashboard/DashboardPage.tsx`** — новая секция
  «Active Campaigns» между greeting и Train Hero. Кнопки «Campaign history»
  (`/campaigns?tab=history`) и «+ New campaign» (`/campaigns?new=1`).
  Удалена ссылка Campaigns из Quick links.
- **`frontend/src/features/dashboard/components/CallHistorySection.tsx`** —
  фиолетовый бейдж с именем кампании в `HistoryCard`, кликабельный
  в `/campaigns/:id`.
- **`frontend/src/features/report/components/ReportCard.tsx`** —
  такой же бейдж в `ReportCard`.

### Frontend (Train → Coach: проброс campaignId)

- **`frontend/src/features/train/useCallSession.ts`** — `CallConfig.campaignId`,
  `CallSession.campaignId`. `initiateCall` сохраняет в session;
  `submitTurn` читает и передаёт в `aiApi.chat`.
- **`frontend/src/features/train/useStreamingTurn.ts`** — берёт `campaignId`
  из `sessionRef.current`, передаёт в `aiApi.chatStream`.
- **`frontend/src/features/train/components/SetupScreen.tsx`** — `campaignId`
  prop, прокидывается в `onStart(config)`.
- **`frontend/src/features/train/TrainPage.tsx`** — передаёт `campaignId`
  в `SetupScreen` и в `navigate('/report', {state: {session: {campaignId}}})`.
- **`frontend/src/features/report/ReportPage.tsx`** —
  `CallSessionData.campaignId`, передаётся в `aiApi.coach({campaignId})`.

### Frontend (i18n)

- **`campaigns.json`** (en/ru/uk) — добавлено:
  - `tabs.active`, `tabs.history`, `historyEmpty`
  - `status.{draft,confirmed,active,completed}`
  - `card.{continueBuilding,viewCampaign,delete}`
  - `wizard.*` (step1Title, step2Title, step3Title, targetCompany,
    prospectUrl, continue, createCampaign, …)
  - `detail.*` (backToCampaigns, refineWithAI, miniDashboard.*,
    research.*, calls.*, emails.*, markComplete, reopen, …)
- **`dashboard.json`** (en/ru/uk) — добавлен блок `activeCampaigns`
  (title, empty, newButton, historyButton). Удалена секция
  `tools.campaigns` (теперь дублирует Active Campaigns секцию).

## Состояние кода

- ✅ `npm run typecheck` — проходит (gateway + frontend).
- ✅ `npm run build` — проходит (gateway tsc + frontend tsc + vite build).
- ⚠️ `npm run lint` — падает с ошибкой «ESLint couldn't find an eslint.config».
  Это **предсуществующая** проблема репозитория (ESLint v9 требует
  `eslint.config.js`, а в репо его нет). Не связано с этой задачей.
- ⚠️ Миграции **не применены** — нужен `npm run supabase:reset` на локальной
  БД и затем применить на production Supabase отдельно.
- 🟡 Граф `graphify-out/` не обновлён — стоит запустить `graphify update .`
  после применения миграций.

## Что нужно проверить руками

1. **Применить миграции локально**: `npm run supabase:reset` —
   убедиться что 0016–0019 применяются без ошибок. Проверить:
   - `\d call_reports` показывает `campaign_id`
   - `\d campaign_research` и `\d campaign_emails` существуют с RLS
   - `campaigns.status` принимает `'completed'`

2. **Запустить dev**: `npm run dev:gateway` + `npm run dev:frontend`,
   залогиниться.

3. **Golden path**:
   - Dashboard → секция «Active campaigns» пустая.
   - «+ New campaign» → goal + target «Stripe» → research выполняется
     (вертится спиннер) → «Open campaign».
   - В кампании: brief пустой, Research panel показывает signals для Stripe,
     mini-dashboard все нули.
   - «Practice this campaign» → SetupScreen с pre-filled persona (из ICP) →
     провести звонок → завершить → отчёт → вернуться в кампанию →
     tile «Calls» = 1, звонок в списке «Calls in this campaign».
   - `/reports` → у звонка фиолетовый бейдж со словом «Stripe outreach»
     (или как назвал пользователь), кликабельный → ведёт в `/campaigns/:id`.
   - В кампании: «Generate email» → переход на `/generate?campaignId=...`
     → форма заполняется, генерим → email появляется в «Saved emails».
   - «Mark as complete» → status badge переключается на фиолетовый
     «Completed», кампания исчезает из Active tab, появляется в
     `/campaigns?tab=history`. «Reopen» возвращает в active.

4. **Standalone проверки**:
   - `/train` без campaignId → звонок без бейджа в `/reports`.
   - `/research` без campaignId → результат не сохраняется (ephemeral).
   - `/generate` без campaignId → email не сохраняется (ephemeral).

5. **Edge cases**:
   - Wizard «Skip research» — campaign создаётся, research не запускается.
   - Wizard error path — кнопка Retry повторяет.
   - Refresh research из CampaignDetailPage — переход в `/research?campaignId=...`,
     после run новый primary, старые в `research.history`.

## Открытые вопросы / возможные улучшения

- **Bundle size warning**: vite build предупреждает что bundle > 500 kB.
  Не задача этой ветки — отдельная оптимизация code-splitting.
- **CampaignDetailPage labels не i18n'нуты в context editor** (Product name,
  ICP — industries, etc.) — оставлены на английском как было до изменений.
  Перевод этих ключей — отдельная мини-задача.
- **`/reports` без campaign-фильтра**: можно добавить dropdown фильтрации
  по кампании (deferred — бейдж пока достаточен).
- **`usage_events.campaign_id`**: не добавляли отдельную колонку — campaign_id
  едет в `metadata.campaignId`. Если понадобится фильтровать usage по
  кампании для аналитики, тогда добавить колонку отдельной миграцией.
- **`research_data` и `research_triggered_at`** — удалены в миграции 0018
  как неиспользуемые. Если на проде у кого-то были populated данные —
  они потеряются. Проверить production data перед deploy.
- **Wizard «Skip research» checkbox**: i18n ключ называется `step2Skip`,
  но используется в шаге 1 как чекбокс. Имя осталось от ранней версии плана —
  можно переименовать на `skipResearch` в полировке.
- **AI-чат для кампании** (`/campaigns/:id/chat`) — оставлен как был.
  Доступ через банер «Refine with AI» и кнопку «View AI chat» в шапке.

## Команды

```bash
# Подтянуть миграции в локальный Supabase
npm run supabase:reset

# Dev
npm run dev:gateway          # :3001
npm run dev:frontend         # :5173

# Проверка
npm run typecheck            # ✅ проходит
npm run build                # ✅ проходит
npm run lint                 # ⚠️ падает: предсуществующая проблема ESLint config

# После применения миграций обновить knowledge graph
graphify update .
```

## Git состояние на момент handoff

Изменения не закоммичены. Все правки в working tree. Для коммита:

```bash
git add supabase/migrations/0016_call_reports_campaign_link.sql \
        supabase/migrations/0017_campaigns_completed_status.sql \
        supabase/migrations/0018_campaign_research.sql \
        supabase/migrations/0019_campaign_emails.sql \
        gateway/src/types/index.ts \
        gateway/src/services/campaign.service.ts \
        gateway/src/routes/campaigns/index.ts \
        gateway/src/routes/ai/research.ts \
        gateway/src/routes/ai/coach.ts \
        gateway/src/routes/ai/chat.ts \
        gateway/src/routes/ai/generate-emails.ts \
        gateway/src/routes/reports/index.ts \
        frontend/src/types/index.ts \
        frontend/src/api/gateway.ts \
        frontend/src/features/campaigns/ \
        frontend/src/features/dashboard/DashboardPage.tsx \
        frontend/src/features/dashboard/components/CallHistorySection.tsx \
        frontend/src/features/report/ReportPage.tsx \
        frontend/src/features/report/components/ReportCard.tsx \
        frontend/src/features/train/ \
        frontend/src/i18n/locales/en/campaigns.json \
        frontend/src/i18n/locales/en/dashboard.json \
        frontend/src/i18n/locales/ru/campaigns.json \
        frontend/src/i18n/locales/ru/dashboard.json \
        frontend/src/i18n/locales/uk/campaigns.json \
        frontend/src/i18n/locales/uk/dashboard.json
```

Также в working tree есть **предыдущие** правки, не связанные с этой задачей
(см. `git status` на момент старта сессии):
- `.github/workflows/deploy.yml`, `gateway/package.json`, `gateway/src/config.ts`,
  `gateway/src/routes/health.ts`, `gateway/src/services/ai.service.ts`,
  `gateway/src/lib/logger.ts` (untracked), `gateway/tsconfig.prod.json` (untracked),
  и некоторые мелкие правки в `frontend/src/api/gateway.ts`,
  `frontend/src/features/dashboard/DashboardPage.tsx`,
  `frontend/src/features/generate/GeneratePage.tsx`,
  `frontend/src/features/generate/ProspectForm.tsx`,
  `frontend/src/features/research/ResearchPage.tsx`,
  `frontend/src/features/train/components/SetupScreen.tsx`.

**Это работа предыдущей сессии**, не часть Campaigns-перестройки. Перед
коммитом — разделить на два коммита или сначала закоммитить предыдущие,
потом текущие.
