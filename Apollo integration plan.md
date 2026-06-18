# Apollo.io Integration — Feature Tracker & Handoff

> **Локальный файл, не коммитится** (в `.gitignore`). Это единый документ передачи контекста и трекинга фичи.
> Ассистент (Claude) **обновляет его автоматически** после каждого значимого шага реализации.
> Ветка фичи: `feature/apollo-integration`.
> Последнее обновление: 2026-06-05.

---

## 1. Контекст и обсуждения

### Рамка
Целевые клиенты **уже живут в Apollo.io** (база людей/компаний, списки, сиквенсы, звонилка, аналитика). Apollo для них — **система записи и движок отправки**. Наш продукт — это **AI-слой персонализации и подготовки** поверх их данных: research-сигналы, генерация писем (фреймворки A/B/C/D), симулятор звонков, коучинг.

Цель интеграции: **встать в середину их воронки**, а не заменять Apollo. Клиент собирает контакты в Apollo → мы обогащаем их AI → (в будущих итерациях) возвращаем готовый контент обратно в Apollo, откуда он и отправляется.

### Карта интеграции (3 направления потока данных)

**Направление 1 — Apollo → Наш тул (inbound):**
| Apollo-функция | API | Что делаем |
|---|---|---|
| Saved lists / People Search | `POST /v1/mixed_people/search` | Импорт лидов в нашу кампанию |
| People/Org Enrichment | `/v1/people/match`, `/v1/organizations/enrich` | Фирмографика/intent как вход в Research |
| Bulk Enrichment (до 10) | `/v1/people/bulk_match` | Пакетное обогащение перед генерацией |

**Направление 2 — Наш тул → Apollo (writeback):** «встроиться в воркфлоу» — то, что сгенерировали, возвращается туда, откуда клиент отправляет.
| Наш артефакт | Куда в Apollo | API |
|---|---|---|
| Сгенерированное письмо | Контакт в существующий Sequence | `POST /v1/emailer_campaigns/{id}/add_contact_ids` |
| Research-сигналы / angle | Custom fields / notes контакта | `PATCH /v1/contacts/{id}` (`typed_custom_fields`) |
| Коуч-отчёт | Note / task контакта | contacts/tasks API |

⚠️ Apollo API позволяет **добавить контакт в существующий sequence**, но **не даёт программно собирать тело шагов** произвольным текстом. Реалистичный writeback письма — custom field/note или add-to-sequence. Валидировать на итерации 2.

**Направление 3 — Apollo webhooks → мы (событийная):** «добавлен в sequence → авто Research+Generate», «пришёл ответ/негатив → coaching-подсказка», async-результаты enrichment. Требует публичного webhook-приёмника с верификацией подписи (нового в gateway сейчас нет).

### Killer-loop
```
Apollo list ──import──▶ Наша кампания
                          │
                  Research (Apollo enrich + web search)
                          │
                  Generate (письмо под сигнал)
                          │
   writeback ◀── custom field / add-to-sequence ──▶ Apollo отправляет
                          │
        (опц.) Train/Coach на основе ответов
```

### Ключевые ограничения
- **Master key**: часть эндпоинтов Apollo (usage stats, users list) требует master-ключ; обычный API-ключ даёт 403. Влияет на текст ошибок и доку для тенанта.
- **Credits**: enrich/search жгут кредиты Apollo-аккаунта **клиента** — надо показывать/ограничивать, иначе сожжём его лимит.
- **Тарифный план клиента**: на бесплатном Apollo API не отдаёт email — для enrichment-сценариев нужен платный план.
- **PII/GDPR**: email/phone реальных людей — ответственность за хранение.

### Ссылки на доку Apollo
- People Search: https://docs.apollo.io/reference/people-api-search
- People Enrichment: https://docs.apollo.io/reference/people-enrichment
- Bulk People Enrichment: https://docs.apollo.io/reference/bulk-people-enrichment
- Add Contacts to Sequence: https://docs.apollo.io/reference/add-contacts-to-sequence
- API Pricing / credits: https://docs.apollo.io/docs/api-pricing
- Rate limits / master key: https://docs.apollo.io/reference/view-api-usage-stats
- Create API Keys: https://docs.apollo.io/docs/create-api-key

---

## 2. Архитектурные решения

- **Ключ Apollo — per-tenant (BYO key)**, без платформенного env-fallback. Ложится в `tenant_ai_keys.apollo_key_enc` рядом с AI-ключами, шифрование AES-256-GCM (`encryption.ts`). Отсутствие ключа = понятная ошибка, не баг (согласуется с проектным решением по AI-ключам).
- **Research переиспользуем как есть** — `POST /ai/research` уже принимает `{ company, prospectName?, prospectUrl?, campaignId? }` и сам пишет `research_runs` + `campaign_research`. Лид просто префилит вызов.
- **Новая таблица `campaign_leads`** — лёгкое хранилище импортированных контактов (отдельной таблицы лидов в кампании сейчас НЕТ; Research работает по строке `company`). Хранит `apollo_person_id` — задел под writeback/дедуп.
- **MVP без reveal email/phone** — используем только поля из people-search (имя, титул, компания, домен, LinkedIn, локация), чтобы не жечь Apollo credits. Reveal — итерация 3.
- Apollo — **не** `AiProvider`; отдельный резолвер ключа и отдельный сервис/роуты, чтобы не ломать AI-абстракцию.

---

## 3. MVP (текущая итерация) — Import лидов → Research

Scope: (1) хранить Apollo-ключ тенанта; (2) искать людей по ICP-фильтрам и импортировать как лидов кампании; (3) по лиду запускать существующий Research.

### Чеклист

**Инфраструктура**
- [~] Ветка `feature/apollo-integration`
- [~] Трекер `Apollo integration plan.md` + `.gitignore`

**Migration** (`supabase/migrations/0027_apollo_integration.sql`)
- [x] `ALTER TABLE tenant_ai_keys ADD COLUMN apollo_key_enc text`
- [x] Таблица `campaign_leads` + RLS + индексы + uniq `(campaign_id, apollo_person_id)`
- [x] Расширить CHECK `usage_events.event_type`/`feature` (`leads_imported` / `apollo`; заодно добавлены ранее отсутствовавшие `sequence_generated`, `campaign_chat`, `sequences`, `campaign`)

**Backend**
- [x] `resolveApolloKey(tenantId)` (в `apollo.service.ts`), без env-fallback
- [x] `setTenantAiKeys()` — ветка `apolloKey`; `getTenantAiKeyStatus()` — `apollo: boolean`
- [x] `aiKeyRoutes` PUT/GET — поле `apolloKey`/`apollo`
- [x] `apollo.service.ts` — `searchPeople()` → `POST /v1/mixed_people/search`, нормализация + обработка 429/403/timeout
- [x] `campaign-leads.service.ts` — import (upsert+дедуп), list, setLeadResearchRun
- [x] Роуты `routes/apollo/index.ts`: `POST /apollo/search`, `POST /campaigns/:id/leads/import`, `GET /campaigns/:id/leads`, `PATCH /campaigns/:id/leads/:leadId`; регистрация в `server.ts`
- [x] `track()` события импорта (`leads_imported`/`apollo`)
- [ ] (опц., отложено) demo-гейт `apolloSearchesPerDay` — пока только `track()`

**Frontend**
- [x] Поле «Apollo API key» в `TenantAdminPage.tsx`
- [x] `ApolloImportPanel.tsx` в `CampaignDetailPage.tsx` (поиск → результаты → импорт → лиды → Research per lead, реюз `SignalCard`)
- [x] `apolloApi` в `gateway.ts` (search/importLeads/listLeads/linkResearchRun)
- [x] Типы `ApolloLeadCandidate`, `CampaignLead`, `ApolloSearchResult` (frontend + gateway)
- [x] i18n (en/ru/uk) в namespace `campaigns` (`detail.apollo.*`), `admin` (`aiSettings.apollo`)

**Verification**
- [x] `supabase:reset` → таблица `campaign_leads`, колонка `apollo_key_enc`, обновлённые CHECK подтверждены в БД
- [ ] e2e с реальным Apollo-ключом: ключ → поиск → импорт → research per lead → usage_events (требует ручной прогон с валидным ключом)
- [x] `lint && typecheck && build` — чисто
- [x] `graphify update .` — граф обновлён (4361 nodes)

---

## 4. Журнал прогресса

### 2026-06-05 — обсуждение
- Обсудили scope интеграции с Apollo. Выбран MVP: **Import лидов → Research**. Ключ — per-tenant BYO. Лимиты — пока только `track()`, решение отложено.
- Утверждён план (`/Users/artem/.claude/plans/shimmering-gliding-cookie.md`).
- Создана ветка `feature/apollo-integration`. Создан этот трекер, добавлен в `.gitignore`.

### 2026-06-05 — MVP реализован (не закоммичено)
Изменённые/новые файлы:
- Migration: `supabase/migrations/0027_apollo_integration.sql`.
- Gateway: `services/apollo.service.ts` (new), `services/campaign-leads.service.ts` (new), `routes/apollo/index.ts` (new), `services/tenant.service.ts` (apollo key set/status), `routes/tenants/index.ts` (схема ключей), `types/index.ts` (Apollo-типы + usage union), `server.ts` (регистрация роутов).
- Frontend: `features/campaigns/components/ApolloImportPanel.tsx` (new), `features/campaigns/CampaignDetailPage.tsx` (секция), `features/admin/TenantAdminPage.tsx` (поле ключа), `api/gateway.ts` (`apolloApi` + ключи), `types/index.ts` (Apollo-типы), i18n `en|ru|uk` для `campaigns` и `admin`.

Проверки: typecheck/lint/build — чисто; `supabase:reset` применил 0027, объекты подтверждены в БД (`campaign_leads`, `apollo_key_enc`, обновлённые CHECK); граф обновлён.

- **Дальше:** ручной e2e с валидным Apollo-ключом (поиск → импорт → research per lead → usage_events). Затем — коммит и при необходимости итерация 2 (writeback).
- **Открытые вопросы:** модель demo-лимитов под Apollo credits; нужен ли master key для people-search на плане клиента; качество маппинга `q_keywords` для индустрий (Apollo industries точнее через `organization_industry_tag_ids`, но это требует справочника тегов — на MVP используем keywords).

---

## 5. Roadmap следующих интеграций

**Итерация 2 — Writeback в Apollo** (приоритет: высокий — замыкает воркфлоу)
- Контакт в существующий sequence: `POST /v1/emailer_campaigns/{id}/add_contact_ids`.
- Research-сигналы/письма → `typed_custom_fields`/notes контакта.
- Требует маппинга `apollo_person_id` ↔ наш лид (уже закладываем в `campaign_leads`).
- Валидировать пределы Apollo API по созданию контента шагов.

**Итерация 3 — Enrichment с reveal** (приоритет: высокий)
- `POST /v1/people/match` и bulk-match → verified email/phone перед Generate.
- Учёт Apollo credits, demo-гейт, индикация расхода в UI.

**Итерация 4 — Событийная интеграция (webhooks)** (приоритет: средний)
- Публичный приёмник с верификацией подписи.
- Триггеры: «добавлен в sequence → авто Research+Generate», «ответ/негатив → coaching».

**Итерация 5 — Intent/Signals из Apollo** (приоритет: средний)
- Buying intent + news Apollo как доп. источник сигналов в Research (комбинируем с web search).
