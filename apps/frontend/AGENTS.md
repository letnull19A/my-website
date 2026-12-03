<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
<!-- intent-skills:start -->
# TanStack Intent - before editing files, run the matching guidance command.
# Frontend tRPC skills — клиент, линки, React Query
tanstackIntent:
  - id: "@trpc/client#client-setup"
    run: "pnpm dlx @tanstack/intent@latest load @trpc/client#client-setup"
    for: "Create a vanilla tRPC client with createTRPCClient<AppRouter>(), configure link chain with httpBatchLink/httpLink, dynamic headers for auth, transformer on links (not client constructor). Infer types with inferRouterInputs and inferRouterOutputs. AbortController signal support. TRPCClientError typing."
  - id: "@trpc/client#links"
    run: "pnpm dlx @tanstack/intent@latest load @trpc/client#links"
    for: "Configure the tRPC client link chain: httpLink, httpBatchLink, httpBatchStreamLink, splitLink, loggerLink, wsLink, createWSClient, httpSubscriptionLink, unstable_localLink, retryLink. Choose the right terminating link. Route subscriptions via splitLink. Build custom links for SOA routing. Link options: url, headers, transformer, maxURLLength, maxItems, connectionParams, EventSource ponyfill."
  - id: "@trpc/tanstack-react-query#react-query-setup"
    run: "pnpm dlx @tanstack/intent@latest load @trpc/tanstack-react-query#react-query-setup"
    for: "Set up @trpc/tanstack-react-query with createTRPCContext(), TRPCProvider, useTRPC() hook, queryOptions/mutationOptions factories, query invalidation via queryClient.invalidateQueries with queryFilter, and type inference with inferInput/inferOutput."
<!-- intent-skills:end -->

## Project facts — frontend

- **Workspace package**: `frontend` (`apps/frontend/package.json`, private). Устанавливается через корень: `pnpm install --frozen-lockfile`.
- **Package manager**: pnpm 11 (lockfile: `pnpm-lock.yaml` в корне, pinned как `pnpm@11` в `Dockerfile:6`). Внутри `apps/frontend` используй `pnpm --filter frontend <script>` из корня или `pnpm <script>` внутри директории.
- **Next.js 16.4.6 + React 19.3.1 + Payload CMS 3.94.2** — check `node_modules/next/dist/docs/` for API changes.
- **Deployment**: SSR (`output: "standalone"` в `next.config.ts`), Docker-образ Node-сервера из `apps/frontend/.next/standalone` (CMD `node apps/frontend/server.js`) через Dokploy. `.github/workflows` удалён. Build-args: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL` (инлайнятся в клиентский бандл при сборке); runtime: `SITE_URL` (`src/lib/site.ts`), `API_URL` (legacy tRPC), `PAYLOAD_SECRET`, `DATABASE_URL`, S3/OpenRouter env. Payload-миграции применяются на старте (`prodMigrations`), CLI в standalone нет.
- **Payload**: `src/payload.config.ts`, admin `/admin`, REST `/api/*`, GraphQL `/api/graphql`. Коллекции — `src/collections/`; типы — `src/payload-types.ts` (генерировать, не править вручную); миграции — `src/migrations/`. Админка dark-only (`admin.theme: 'dark'`).
- **`"type": "module"` в `apps/frontend/package.json` обязателен**: без него Payload CLI (`payload generate:types`, `migrate`) падает на двойной загрузке `undici`/`CacheStorage` в CommonJS-проекте (payload#19475). Не удалять.
- **Auth**: `/admin` — passwordless Telegram OTP. Payload local strategy выключена (`disableLocalStrategy: { enableFields, optionalPassword }`), кастомная strategy `telegram-session` читает HttpOnly cookie и серверную сессию из `telegram-sessions`. 5 неверных кодов → бессрочный `lockUntil`; разблокировка только `/unblock` через Telegram webhook. Код: `src/lib/auth/telegram/`, UI: `src/components/admin/telegram-login.tsx`, стили: `src/app/(payload)/custom.scss`.
- **Tailwind v4**: Uses `@tailwindcss/postcss` plugin. There is no `tailwind.config.js` — config lives in CSS via `@theme` directives and in `components.json`.
- **shadcn/ui**: Config at `apps/frontend/components.json`. Style: `base-nova`, RSC + TSX, icons from `lucide`. Add components with `pnpm --filter frontend dlx shadcn@latest add <component>` или `npx shadcn@latest add <component>` внутри `apps/frontend`.
- **Path aliases**: `@/*` → `apps/frontend/src/*` (set in `apps/frontend/tsconfig.json` + `apps/frontend/components.json`); `@payload-config` → `src/payload.config.ts`.
  - `@/components` → `src/components`, `@/components/ui` → `src/components/ui`, `@/lib` → `src/lib`, `@/lib/utils` → `src/lib/utils.ts`, `@/hooks` → `src/hooks`.
  - Обращение к компонентам — через `@/components/${componentName}` (например, `import { Button } from "@/components/ui/button"`).
  - Всегда используй алиас `@/` вместо относительных путей (`../`, `./`). Пример: `import { cn } from "@/lib/utils"` вместо `from "../../lib/utils"`.
  - Алиас резолвится через `baseUrl: "."` + `paths` в `tsconfig.json`; дополнительной настройки bundler не требуется (Next.js подхватывает автоматически).
- **Entry points**: `src/app/(site)/layout.tsx` (публичный root layout), `src/app/(site)/page.tsx` (home), `src/app/(payload)/layout.tsx` (Payload root layout), `src/payload.config.ts`. В `src/app/` **нет** `layout.tsx`: два root layout уже используются route groups.
- **UI library**: `@base-ui/react` + `class-variance-authority` for component variants.
- **Design files**: `docs/design/*.pen` (Penpot references for portfolio/shadcn designs) — в корне.
- **Theme**: Dark-only — светлой темы нет. `src/app/globals.css` defines `:root` and `.dark` with identical dark tokens (`--background: #0C0D0A`, `color-scheme: dark`). Не добавлять светлую тему, переключатель темы или `light` варианты — сайт всегда в тёмной теме. `src/app/global-not-found.tsx` импортирует тот же CSS для глобального 404.
- **Аналитика**: GTM (`GTM-T53CFPJ4` = `GTM_ID` в `src/lib/site.ts`) через `@next/third-parties` + **Google Consent Mode v2**. `GtmGate` грузит GTM всегда; `src/lib/consent.ts` держит `ad_storage`/`ad_user_data`/`ad_personalization`/`analytics_storage` в `denied` по умолчанию (inline `beforeInteractive`-скрипт `consent-mode-bootstrap` в root layout, до `gtm.js`). `CookieBanner` («OK» → `accepted`, «X»/«DECLINE» → `declined`) пишет решение в localStorage и пушит `consent update`; сохранённый `accepted` повторяется бутстрапом до загрузки контейнера. До согласия GA4 получает только cookieless-пинги, после — полные события. Не рендерить `GoogleTagManager` в layout напрямую — только через `GtmGate`. Клиентские события — каталог в `src/lib/analytics.ts` (обёртки над `sendGTMEvent` с комментариями, что каждая метрика отвечает): конверсии `contact_form_submit`/`chat_message_sent`, каналы `contact_channel_click`, контент `share_click`/`article_engaged`/`case_action_click`, сбой `chat_failed`. Новые события добавлять туда же, не дергать `sendGTMEvent` напрямую в компонентах.

## Monorepo notes

- Код фронтенда живёт **только** в `apps/frontend/`. Импорты `@/` резолвятся внутри этого пакета, а не из корня.
- `next.config.ts:sassOptions.includePaths` указывает на `["./src/styles", "./src"]` относительно `apps/frontend/`.
- SSR-билд: `pnpm --filter frontend build` → `apps/frontend/.next` (standalone-сервер: `.next/standalone/apps/frontend/server.js` + `.next/static` — копируются Dockerfile'ом). Локально: `pnpm dev:frontend` из корня или `pnpm dev` внутри `apps/frontend`. Билд не требует БД/env: Payload инициализируется только в рантайме.
- Docker: **контекст — корень монорепозитория** (`docker build -f apps/frontend/Dockerfile -t my-website-frontend .`; Dockerfile поддерживает и app-context — тогда клонирует репо по `GIT_REPO`/`GIT_REF`). Builder: `pnpm install` → `pnpm --filter schemas/api build` → `next build --webpack` (Turbopack требует >1.3 ГБ RAM и падает на небольших билд-хостах). Runner: `.next/standalone` + static + public + `appctl-client.mjs`; ENTRYPOINT `appctl`, CMD `server` → `node apps/frontend/server.js`; healthcheck `GET /api/health`, `MEDIA_DIR=/app/media`, `DOCUMENTS_DIR=/app/documents`.
- **Container CLI**: `appctl` (`docker/appctl-client.mjs` + `src/lib/admin-cli/`) calls the live server's authenticated `/api/internal/ctl` endpoint. Use `docker exec <container> appctl auth:status`, `auth:send-code`, `auth:reset-limits --force`, `auth:clear-codes`, `sessions:list`, `sessions:revoke --all`, `rate-limit:reset`, `telegram:set-webhook`, `articles:covers [--limit <n>] [--force]`, `migrate`.
- **AI-статьи**: `article-generate` → markdown + брендовая обложка (`src/lib/articles/cover.ts`; `sharp` + SVG, в рантайм-образе нужны `fontconfig`/`ttf-dejavu`) в Media (`coverImage`, S3 при `S3_BUCKET`) + 1–2 Mermaid-диаграммы в markdown. Рендер — `components/markdown-renderer/mermaid-diagram.tsx` (клиентский, `securityLevel: 'strict'`). Бэкфилл обложек — `appctl articles:covers` и scheduled job `article-covers` (`ARTICLE_COVERS_CRON`, по умолчанию `*/10 * * * *`; `ARTICLE_COVERS_MAX=3`; выключается `ARTICLE_COVERS_ENABLED=false`). Job ставится в очередь на старте; при `S3_BUCKET` без S3 считает пропавшие локальные файлы отсутствующими и перегенерирует.
- **Расписание**: writer по умолчанию ежедневно в 09:00 UTC, radar — ежедневно в 08:00 UTC, чтобы к запуску writer'а была свежая тема. Легаси weekly-значения (`0 9 * * 1` / `0 9 * * 0`) маппятся в daily; кастомный cron в env имеет приоритет. Эффективные значения пишутся при старте: `[content] writer=... cron=... radar=... cron=...`.
- **S3**: в Dokploy project-level vars требуют ссылок в env приложения (`S3_BUCKET=${{project.S3_BUCKET}}` и т.д.), иначе медиа уходит в локальный `/app/media`. Стартовый лог `[content] ... s3=on/off S3_BUCKET=set/unset` показывает фактическое состояние. `auth:reset-limits` без `--force`/`ADMIN_CLI_ALLOW_UNLOCK=true` отказывает: разблокировка только Telegram `/unblock`.
- Backend: не импортировать напрямую `apps/backend` в frontend-коде. Контент — Payload Local API; legacy tRPC (`@trpc/client` → `/trpc` + superjson) — только при `CONTENT_SOURCE=trpc` и для клиентских компонентов.

## Commands

```bash
pnpm dev          # внутри apps/frontend — Next + Payload (http://localhost:3000)
pnpm build        # внутри apps/frontend — SSR-билд (next build --webpack → .next, standalone)
pnpm start        # next start — локальный запуск production SSR-сервера (порт 3000)
pnpm lint         # ESLint (flat config in eslint.config.mjs)
pnpm storybook    # Storybook on http://localhost:6006

# Payload
pnpm payload             # CLI (payload --help)
pnpm migrate             # применить миграции (DATABASE_URL обязателен)
pnpm migrate:create      # сгенерировать миграцию после изменения коллекций
pnpm generate:types      # src/payload-types.ts
pnpm generate:importmap  # src/app/(payload)/admin/importMap.js
pnpm seed                # apps/backend/data/db.json → Payload
pnpm telegram:set-webhook # Telegram webhook для /unblock (нужен HTTPS SITE_URL)

# Из корня (рекомендуется):
pnpm dev:frontend
pnpm build:frontend
pnpm lint:frontend
pnpm migrate
```

## Conventions

- Components go in `src/components/ui/` (shadcn convention from `components.json`).
- Shared utilities in `src/lib/utils.ts` (`cn` helper using `clsx` + `tailwind-merge`).
- ESLint uses flat config (`eslint.config.mjs`) with `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`.
- TypeScript: strict mode, no emit, incremental builds (`tsconfig.tsbuildinfo`).
- Серверные зависимости допустимы (SSR); серверное чтение данных — только через `src/lib/server-api.ts` из Server Components / Route Handlers / `generateMetadata`.

## API

- **Контент**: источник правды — Payload Postgres. `src/lib/server-api.ts` читает Local API (`getPayload`, `overrideAccess: false` → только published) и маппит в `ArticleCardProps`/`CaseCardProps`; сигнатуры функций сохранены. `CONTENT_SOURCE=trpc` возвращает legacy-путь через NestJS.
- **Legacy contract**: `packages/schemas` (zod) + `packages/api` (AppRouter) — для `CONTENT_SOURCE=trpc`.
- tRPC-клиент: `src/lib/trpc/client.ts` (`httpBatchLink` → `/trpc`, superjson, `createTRPCOptionsProxy` → `trpc`), `src/lib/trpc/provider.tsx` (QueryClient) — для клиентских компонентов.
- SSR-данные: при ошибке Payload — «данные недоступны», подмены моками нет. `src/config/` — только `social.ts` (соц-ссылки).
- **RAG**: `src/lib/rag/` — `chunk.ts`, `embed.ts` (OpenRouter embeddings), `extract.ts` (`unpdf`/`mammoth`), `store.ts` (raw `rag_chunks` + pgvector), `search.ts`. Ingestion job — `src/jobs/rag-ingest.ts` (`autoRun` каждую минуту, очередь `rag`). API: `POST /api/rag/search`, `POST /api/chat` (OpenRouter chat + RAG-контекст, UI-message stream).
- **Telegram auth API**: `GET /api/auth/telegram/status`, `POST /api/auth/telegram/request`, `POST /api/auth/telegram/verify`, `POST /api/telegram/webhook` (secret header). Не добавлять HTTP-эндпоинт разблокировки: только Telegram `/unblock`.
- `Case.actions[].emphasis: 'primary' | 'secondary'` — семантика из контракта; маппинг в варианты кнопок — в `case-card.tsx` (`resolveVariant`), UI-варианты в контракт не приходят.
- Build-args запекаются в клиентский бандл при сборке: `NEXT_PUBLIC_SITE_URL` (`src/lib/site.ts`), `NEXT_PUBLIC_API_URL` (`src/lib/trpc/client.ts`); runtime-переменные `SITE_URL` / `API_URL` перекрывают их на сервере.
