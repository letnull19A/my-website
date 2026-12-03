<!-- intent-skills:start -->
# TanStack Intent - before editing files, run the matching guidance command.
# Shared tRPC skills (root) — контракт и трансформер, общие для frontend/backend
tanstackIntent:
  - id: "@trpc/server#server-setup"
    run: "pnpm dlx @tanstack/intent@latest load @trpc/server#server-setup"
    for: "Initialize tRPC with initTRPC.create(), define routers with t.router(), create procedures with .query()/.mutation()/.subscription(), configure context with createContext(), export AppRouter type, merge routers with t.mergeRouters(), lazy-load routers with lazy()."
  - id: "@trpc/server#validators"
    run: "pnpm dlx @tanstack/intent@latest load @trpc/server#validators"
    for: "Configure input and output validation with .input() and .output() using Zod, Yup, Superstruct, ArkType, Valibot, Effect, or custom validator functions. Chain multiple .input() calls to merge object schemas. Standard Schema protocol support. Output validation returns INTERNAL_SERVER_ERROR on failure."
  - id: "@trpc/client#superjson"
    run: "pnpm dlx @tanstack/intent@latest load @trpc/client#superjson"
    for: "Configure SuperJSON transformer on both server initTRPC.create({ transformer: superjson }) and every client terminating link (httpBatchLink, httpLink, wsLink, httpSubscriptionLink) to support Date, Map, Set, BigInt over the wire. Transformer must match on both sides. In v11, transformer goes on individual links, not the client constructor."
  - id: "@trpc/server#trpc-router"
    run: "pnpm dlx @tanstack/intent@latest load @trpc/server#trpc-router"
    for: "Entry point for all tRPC skills. Decision tree routing by task: initTRPC.create(), t.router(), t.procedure, createTRPCClient, adapters, subscriptions, React Query, Next.js, links, middleware, validators, error handling, caching, FormData."
<!-- intent-skills:end -->

# AGENTS — Monorepo Entrypoint

Этот файл — корневой entrypoint монорепозитория. Общие правила и маршрутизация по приложениям.
Детальные правила каждого приложения — в его собственном `AGENTS.md`.

## Структура монорепозитория

```
my-website/
├── apps/
│   ├── frontend/            # Next.js 16.4 + Payload CMS 3.94 — SSR (standalone)
│   │   ├── src/
│   │   │   ├── app/(site)/          # публичный сайт (свой root layout)
│   │   │   ├── app/(payload)/       # Payload admin + REST/GraphQL (свой root layout)
│   │   │   ├── collections/         # Users, Articles, Cases, Media, Documents
│   │   │   ├── lib/rag/             # ingestion, embeddings, pgvector search
│   │   │   ├── migrations/          # Payload migrations + rag_chunks
│   │   │   ├── payload.config.ts
│   │   │   └── payload-types.ts     # generated
│   │   ├── public/
│   │   ├── Dockerfile       # из контекста корня: docker build -f apps/frontend/Dockerfile .
│   │   ├── package.json     # name: frontend
│   │   └── AGENTS.md
│   └── backend/             # NestJS 12 Fastify + tRPC
│       ├── src/             # Nest modules (db, trpc, health)
│       ├── data/db.json     # мок-данные (articles, cases)
│       ├── Dockerfile       # multi-stage: root context → node dist/main.js
│       ├── package.json     # name: backend
│       └── AGENTS.md
├── packages/
│   ├── schemas/             # @my-website/schemas — zod-схемы + типы (единый источник)
│   └── api/                 # @my-website/api — tRPC-роутеры, AppRouter
├── docs/
│   ├── api-data-spec.md     # (deprecated) superseded by @my-website/schemas
│   └── design/*.pen
├── pnpm-workspace.yaml      # packages: ["apps/*", "packages/*"]
├── package.json             # workspace root (private, scripts с фильтрами)
└── AGENTS.md                # ← ты здесь
```

## Package manager

- **Node 24.22.3+** — требование Payload 3.94.2 (`^22.23.5 || ^24.22.3 || >=26.13.1`). Node 24.14.1 не подходит; используй `nvm use 24.22.3` (или Docker `node:24.22.3-alpine`).
- **pnpm 11** — единственный пакетный менеджер. Используй `pnpm install`, не `npm install`.
- Lockfile: `pnpm-lock.yaml` в корне (единый для всех workspace).
- Workspace объявлен в `pnpm-workspace.yaml` как `packages: ["apps/*", "packages/*"]`.
- Установка: `pnpm install --frozen-lockfile` или `pnpm install --ignore-scripts` (обход approve-builds)
- Изолированные команды: `pnpm --filter frontend <script>`, `pnpm --filter backend <script>`, `pnpm --filter @my-website/schemas build`

## Корневые команды

```bash
pnpm install              # установить зависимости всех workspace
pnpm dev:frontend          # Next.js + Payload dev server (http://localhost:3000)
pnpm dev:backend           # NestJS dev (http://localhost:4000, watch)
pnpm build:frontend        # schemas/api build -> frontend build -> apps/frontend/.next (standalone SSR)
pnpm lint:frontend         # pnpm --filter frontend lint
pnpm build                 # алиас build:frontend

# Payload (из корня)
pnpm migrate               # применить миграции (нужен DATABASE_URL)
pnpm migrate:create        # сгенерировать миграцию после изменения коллекций
pnpm generate:types        # src/payload-types.ts
pnpm generate:importmap    # src/app/(payload)/admin/importMap.js
pnpm seed                  # залить apps/backend/data/db.json в Payload
pnpm telegram:set-webhook  # зарегистрировать Telegram webhook для /unblock
```

## Приложения

### frontend — `apps/frontend`

- Next.js 16.4.6, React 19.3.1, Payload CMS 3.94.2 (Next.js-native), SSR (`output: "standalone"`), Tailwind v4, shadcn/ui (`base-nova`), `lucide`, `@base-ui/react`, Storybook, tRPC (`@trpc/client`, `@trpc/tanstack-react-query`, `@tanstack/react-query`, `superjson`), `@next/third-parties`.
- Payload: `src/payload.config.ts`; admin `/admin`, REST `/api/*`, GraphQL `/api/graphql`. Коллекции `users`, `articles`, `cases`, `media`, `documents`; БД — Postgres + pgvector (`@payloadcms/db-postgres`), файлы — S3/MinIO/R2 (`@payloadcms/storage-s3`) или локальные `media`/`documents`.
- RAG: `src/lib/rag/` — извлечение PDF/DOCX/TXT/MD (`unpdf`, `mammoth`), чанки, embeddings через OpenRouter (`openai/text-embedding-3-small`, 1536), raw-таблица `rag_chunks` + HNSW. Ingestion — Payload job `rag-ingest` с `autoRun` раз в минуту. Чат — `/api/chat` (OpenRouter chat completions + RAG-контекст), поиск — `/api/rag/search`.
- Auth: `/admin` — passwordless Telegram OTP (`src/lib/auth/telegram/`, `src/components/admin/telegram-login.tsx`). 5 неверных кодов → бессрочная блокировка (`lockUntil`); разблокировка только командой `/unblock` в Telegram webhook `/api/telegram/webhook`. Сессии — HttpOnly cookie + `telegram-sessions`.
- Деплой: Docker-образ Node SSR-сервера (`.next/standalone`, entrypoint `appctl`, CMD `server` → `node apps/frontend/server.js`) через Dokploy (не GitHub Pages). Миграции применяются на старте через `prodMigrations`; Payload CLI в standalone-образе нет, управление — `appctl`.
- Контент-пайплайн: `article-generate` пишет markdown, генерирует брендовую PNG-обложку (`src/lib/articles/cover.ts`, `sharp` + DejaVu-шрифт в рантайм-образе) и кладёт её в Media (S3 при `S3_BUCKET`), а в тексте просит 1–2 Mermaid-диаграммы. Mermaid рендерится на клиенте (`securityLevel: 'strict'`). Бэкфилл обложек — `appctl articles:covers [--limit N] [--force]` и фоновый джоб `article-covers` (`ARTICLE_COVERS_CRON`, по умолчанию каждые 10 минут, `ARTICLE_COVERS_MAX=3` за запуск; отключается `ARTICLE_COVERS_ENABLED=false`). Джоб ставится в очередь на старте и при выключенном S3 перегенерирует обложки, у которых пропал локальный файл; статус S3 виден в стартовом логе `[content] ... s3=on/off`.
- Расписание статей по умолчанию ежедневное: `topic-radar` в 08:00 UTC, `article-generate` в 09:00 UTC. Старые weekly-значения из env (`0 9 * * 0` / `0 9 * * 1`) автоматически трактуются как daily; любой другой cron уважается. Эффективные cron'ы пишутся в лог при старте: `[content] writer=... radar=... covers=...`.
- Env: build-args `NEXT_PUBLIC_SITE_URL` (дефолт `https://letnull19a.github.io/my-website`) и `NEXT_PUBLIC_API_URL` (дефолт `http://localhost:4000`) инлайнятся в клиентский бандл при сборке; runtime-переменные `SITE_URL` и `API_URL` читаются на сервере в рантайме и перекрывают их.
- Dokploy project-level variables **не инжектятся автоматически**: в env приложения (service) нужно ссылаться на них, например `S3_BUCKET=${{project.S3_BUCKET}}`, `S3_ENDPOINT=${{project.S3_ENDPOINT}}`, `S3_ACCESS_KEY_ID=${{project.S3_ACCESS_KEY_ID}}`, `S3_SECRET_ACCESS_KEY=${{project.S3_SECRET_ACCESS_KEY}}`. Иначе `process.env.S3_BUCKET` пустой и медиа пишется в локальный `/app/media`. На старте это видно в логе `[content] ... s3=on/off S3_BUCKET=set/unset`.
- Обязательные runtime env: `PAYLOAD_SECRET` (≥32 символа), `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`; опционально `TELEGRAM_BOT_USERNAME`, `TELEGRAM_ADMIN_EMAIL`, `TELEGRAM_API_BASE_URL`, `TELEGRAM_OTP_TTL_SECONDS`, `TELEGRAM_OTP_RESEND_SECONDS`, `TELEGRAM_MAX_ATTEMPTS`, `TELEGRAM_MAX_CODES_PER_HOUR`, `TELEGRAM_SESSION_TTL_HOURS`, `ADMIN_CLI_SECRET`, `ADMIN_CLI_ALLOW_UNLOCK`, `DATABASE_SSL`, `S3_BUCKET`/`S3_ENDPOINT`/`S3_REGION`/`S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`/`S3_FORCE_PATH_STYLE`/`S3_ACL`/`S3_SIGNED_DOWNLOADS`, `MEDIA_DIR`, `DOCUMENTS_DIR`, `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_CHAT_MODEL`, `EMBEDDINGS_MODEL`, `EMBEDDINGS_DIMENSIONS`.
- Данные: SSR-страницы (`articles`, `cases`, home) читают Payload через Local API в `src/lib/server-api.ts`; `CONTENT_SOURCE=trpc` возвращает старый путь через NestJS. При ошибке — «данные недоступны», без подмены моками. tRPC-клиент `src/lib/trpc/client.ts` остаётся для клиентских компонентов и fallback-периода.
- Route groups: публичный сайт — `src/app/(site)/` (свой root layout), Payload — `src/app/(payload)/` (свой root layout). Не добавлять `src/app/layout.tsx`: два root layout уже используются.
- Аналитика: GTM (`GTM-T53CFPJ4`, константа `GTM_ID` в `src/lib/site.ts`) через `GtmGate` + **Google Consent Mode v2**. GTM грузится всегда, но `ad_storage`/`ad_user_data`/`ad_personalization`/`analytics_storage` по умолчанию `denied`: inline `beforeInteractive`-скрипт `consent-mode-bootstrap` в root layout (`getConsentModeBootstrapScript()` из `src/lib/consent.ts`) выполняется до `gtm.js`. `CookieBanner` пишет решение в localStorage и пушит `consent update` («OK» → `granted`, «X»/«DECLINE» → `denied`); сохранённый `accepted` повторяется бутстрапом до загрузки контейнера. До согласия GA4 получает cookieless-пинги, после — полные события. Не рендерить `GoogleTagManager` в layout напрямую — только через `GtmGate`.
- Алиасы: `@/*` → `apps/frontend/src/*`.
- Тёмная тема only.
- Подробнее: [`apps/frontend/AGENTS.md`](apps/frontend/AGENTS.md)

### backend — `apps/backend`

> Legacy fallback. Контент уже живёт в Payload; NestJS используется только при `CONTENT_SOURCE=trpc` и для старого `/ai-chat`. После parity удаляется.

- NestJS 12 Fastify (`@nestjs/platform-fastify`, `@fastify/cors`), tRPC (`@trpc/server` + `fastifyTRPCPlugin`) — без Swagger, без REST-эндпоинтов articles/cases.
- Данные: `apps/backend/data/db.json` (через `DbService` → `DataSources`). `DbService` валидирует `db.json` zod-схемами при старте — fail-fast при невалидных данных.
- Порт: `4000`, host `0.0.0.0`, health: `GET /health`, `GET /api/health`; tRPC: `GET /trpc/*` (queries), `POST` — только для mutations.
- Контракт — код: `packages/schemas` (zod) + `packages/api` (AppRouter).
- Подробнее: [`apps/backend/AGENTS.md`](apps/backend/AGENTS.md)

### packages — шареные пакеты

- `@my-website/schemas`: zod-схемы `Article`, `Case`, `Health` + `z.infer` типы + `SlugSchema`/`BySlugInputSchema` + `DataSources` интерфейсы. `Case.actions[].emphasis: 'primary' | 'secondary'` — семантика, UI-варианты кнопок в контракт не входят. Зависимость только от `zod`.
- `@my-website/api`: tRPC-роутеры `articles`, `cases`, `health` + `appRouter`/`AppRouter`. Зависит от `schemas`, `@trpc/server`, `superjson`.

## Docker

Сборка **из контекста корня монорепозитория** (чтобы видеть `packages/`):

```bash
docker build -f apps/frontend/Dockerfile -t my-website-frontend . \
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com \
  --build-arg NEXT_PUBLIC_SITE_URL=https://example.com
docker build -f apps/backend/Dockerfile -t my-website-backend .

docker run -p 3000:3000 \
  -e PAYLOAD_SECRET=... \
  -e DATABASE_URL=postgres://... \
  -e SITE_URL=https://example.com \
  -e S3_BUCKET=... -e S3_ENDPOINT=... \
  -e S3_ACCESS_KEY_ID=... -e S3_SECRET_ACCESS_KEY=... \
  -e OPENROUTER_API_KEY=... \
  -e TELEGRAM_BOT_TOKEN=... -e TELEGRAM_ADMIN_CHAT_ID=... \
  -e TELEGRAM_WEBHOOK_SECRET=... \
  my-website-frontend
docker run -p 4000:4000 my-website-backend
```

- Frontend: `node:24.22.3-alpine`, из `.next/standalone` (+ `.next/static`, `public`, `appctl-client.mjs`); ENTRYPOINT `/usr/local/bin/appctl`, CMD `server` → `node apps/frontend/server.js`; healthcheck `GET /api/health`. Build-args `NEXT_PUBLIC_*` запекаются в клиентский бандл; runtime `SITE_URL`, `PAYLOAD_SECRET`, `DATABASE_URL`, S3/OpenRouter/Telegram env. Payload-миграции применяются на старте через `prodMigrations`; первый старт должен быть одной репликой.
- Backend: `node:24-alpine`, `node dist/main.js` (Fastify, tRPC) — legacy fallback.
- Контекст — корень монорепозитория (не `./apps/frontend`).

### Управление запущенным frontend-контейнером

CLI `appctl` — локальный клиент к защищённому `/api/internal/ctl` работающего сервера:

```bash
docker exec <container> appctl auth:status
docker exec <container> appctl auth:send-code
docker exec <container> appctl auth:reset-limits --force   # emergency; otherwise Telegram /unblock
docker exec <container> appctl auth:clear-codes
docker exec <container> appctl sessions:list
docker exec <container> appctl sessions:revoke --all
docker exec <container> appctl sessions:revoke --id <id>
docker exec <container> appctl rate-limit:reset
docker exec <container> appctl telegram:set-webhook
docker exec <container> appctl articles:covers [--limit <n>] [--force]
docker exec <container> appctl migrate
```

`auth:reset-limits` по умолчанию отказывает: разблокировка только через Telegram `/unblock`. Для аварийного сброса нужен `--force` или `ADMIN_CLI_ALLOW_UNLOCK=true`. `rate-limit:reset` очищает in-memory HTTP-лимиты работающего процесса, не снимая блокировку. `appctl` — локальный клиент к защищённому `/api/internal/ctl` в том же контейнере; сервер должен быть запущен.

## API contract

- **Контент (articles/cases)**: источник правды — Payload Postgres. Публичный SSR читает Local API (`src/lib/server-api.ts`), без HTTP-хопа. REST `/api/*` и GraphQL `/api/graphql` — админка/интеграции.
- **Legacy tRPC**: `/trpc` (NestJS, порт 4000) остаётся fallback до parity. Включается `CONTENT_SOURCE=trpc`; контракт — `packages/schemas` + `packages/api`.
- Валидация Payload: поля коллекций + access/hooks; `db.json` валидируется zod только в legacy-контуре.
- Ответы без конвертов: `articles.list` → `Article[]`, `cases.list` → `Case[]`; Payload-мапперы возвращают те же `ArticleCardProps`/`CaseCardProps`.
- RAG: `POST /api/rag/search` → `{ results: RagSearchResult[] }` (только `visibility=public`); `/api/chat` — UI-message stream (text-delta + data-attachment).

## Границы ответственности

- Инфраструктурный агент: монорепозиторий, workspace, Docker (root-context), шареные пакеты — **завершён**.
- CMS: Payload внутри `apps/frontend` (admin/REST/GraphQL, Local API, миграции, jobs, RAG).
- Legacy API: NestJS/tRPC (`packages/api`, `apps/backend`) — только fallback, выводится после parity.
- Frontend-агент: компоненты, Payload-интеграция секций, стили.

## Где что искать

- **Payload config**: `apps/frontend/src/payload.config.ts`
- **Коллекции**: `apps/frontend/src/collections/`
- **Миграции**: `apps/frontend/src/migrations/` (+ raw `rag_chunks`)
- **Payload admin**: `apps/frontend/src/app/(payload)/`
- **RAG**: `apps/frontend/src/lib/rag/`, job `apps/frontend/src/jobs/rag-ingest.ts`
- **Seed**: `apps/frontend/src/scripts/seed.ts` (источник — `apps/backend/data/db.json`)
- **Legacy contract**: `packages/schemas/src/`, `packages/api/src/`
- **Nest entry**: `apps/backend/src/main.ts` (Fastify + fastifyTRPCPlugin)
- **Frontend tRPC client**: `apps/frontend/src/lib/trpc/`
- **Аналитика/consent**: `apps/frontend/src/lib/consent.ts`, `apps/frontend/src/components/gtm-gate/`
- **План миграции**: `docs/payload-cms-plan.md`
- Общие правила: `AGENTS.md` в корне
