# Evolutionary Plan: Payload CMS для статей и RAG-документов

## Target State

- **Reference (что сохраняем):**
  - Публичные URL: `/`, `/articles`, `/articles/[slug]`, `/cases`, `/cases/[slug]`, `/chat`.
  - Контракт данных статей/кейсов: `packages/schemas/src/article.ts`, `packages/schemas/src/case.ts`.
  - Текущие данные: `apps/backend/data/db.json`.
  - SSR-слой: `apps/frontend/src/lib/server-api.ts` (сейчас tRPC → NestJS).
- **Target (что строим):**
  - Payload CMS 3.94.x внутри `apps/frontend` (админка `/admin`, REST `/api`).
  - Postgres + pgvector как БД.
  - Коллекции `users`, `articles`, `cases`, `media`, `documents`, `rag-chunks` (скрытая).
  - Загрузка PDF/DOCX/TXT/MD → извлечение текста → чанки → embeddings → pgvector.
  - SSR читает контент через Payload Local API, без HTTP-хопа в NestJS.
  - RAG-поиск используется в `/api/chat`.
- **Non-negotiable rules:**
  - Тёмная тема и текущий UI не меняются.
  - Публичные URL и `ArticleCardProps`/`CaseCardProps` остаются прежними.
  - Docker-сборка из корня монорепозитория, `output: "standalone"`, Dokploy.
  - Никаких моков вместо реальных данных: при ошибке — «данные недоступны».
  - Payload 3.x stable, не 4.0 beta.

## Current Baseline

### Known facts (проверено)

- `apps/frontend`: Next.js `16.3.0`, React `19.2.8`, `output: "standalone"`, Docker из корня, `next build --webpack`.
- `payload@3.94.2` (latest stable на 2026-11-24) требует:
  - Node `^22.23.5 || ^24.22.3 || >=26.13.1`;
  - Next `>=16.4.5 <17.0.0`;
  - React `~19.2.9 || ^19.3.1` (для `@payloadcms/richtext-lexical`).
- `next@16.4.6` и `react@19.3.1` — актуальные версии, удовлетворяют Payload.
- Payload 3 — Next.js-native: Local API работает только в том же процессе, что и Next.
- Официальный Docker-путь Payload использует `output: "standalone"` и `prodMigrations` для Postgres.
- Jobs Queue официально рекомендован для «create vector embeddings from documents».
- Официальный AI auto-embedding Payload — Enterprise-функция. В OSS embeddings делаются самостоятельно (jobs + pgvector).
- В репозитории нет Postgres/S3/MinIO конфигурации; деплой — Dokploy.
- Корневой layout сайта: `apps/frontend/src/app/layout.tsx`. Payload требует отдельный root layout в `(payload)`.
- В `apps/frontend/src/app` уже есть `api/chat` и `api/health`.

### Assumptions (актуальные)

- Postgres пользователя доступен из приложения и уже содержит pgvector. Confidence: high (подтверждено).
- Есть S3-совместимое хранилище (MinIO/R2). Confidence: high (подтверждено).
- OpenRouter доступен для embeddings и chat completions. Confidence: high (docs проверены).
- Редактор один (владелец), multi-tenant не нужен. Confidence: high.

### Superseded assumptions

- ~~Поднимаем Postgres 17 + pgvector в Dokploy~~ — заменено решением использовать существующий Postgres пользователя.
- ~~Embeddings через OpenAI API или локальный Ollama~~ — заменено решением использовать OpenRouter.
- ~~Storage через постоянный Docker volume~~ — заменено решением использовать S3/MinIO/R2.

### Confidence

- Техническая совместимость и архитектура: **high**.
- Инфраструктурные детали (доступ к БД/S3 из контейнера): **medium** — проверить после получения env.

## Evolution Log

### Step 1. Проверка совместимости версий

- **Hypothesis:** текущий Next 16.3 можно оставить.
- **Check:** npm registry `payload@3.94.2`, `@payloadcms/next@3.94.2`, официальная Installation docs.
- **Finding:** Payload 3.94.2 требует Next `>=16.4.5`, React `19.2.9+`, Node `24.22.3+`. Проект на Next `16.3.0`, React `19.2.8`.
- **Decision:** обновить в `apps/frontend`: Next → `16.4.6`, React/React DOM → `19.3.1`, Node-образ → `node:24.22.3-alpine` (или новее 24.x). Payload → `3.94.2`.
- **Consequence:** отдельный маленький PR «upgrade Next/React» до добавления Payload; иначе `pnpm install` и runtime Payload будут несовместимы.
- **Next step:** Step 2 — выбрать место для Payload.

### Step 2. Где живёт Payload: встроенный или отдельный app

- **Hypothesis:** чище сделать `apps/cms` отдельным Next-приложением.
- **Check:** официальная установка «Adding to an existing app», Local API docs, standalone deployment, monorepo pnpm.
- **Finding:** Payload 3 — это набор route handlers и admin UI внутри Next.js. Local API (`getPayload`) доступен только в том же процессе. Отдельный `apps/cms` означает HTTP-запросы, CORS/CSRF, два деплоя, две версии Next и рассинхронизацию типов.
- **Decision:** встроить Payload в `apps/frontend`. Один Next-процесс, один Docker-образ, один деплой.
- **Rejected alternatives:**
  - `apps/cms` — больше инфраструктуры без выгоды для одного сайта.
  - Payload внутри NestJS — Payload 3 не поддерживает Express/Nest как хост.
  - Payload Cloud — лишняя стоимость, меньше контроля.
- **Consequence:** нужно перестроить route groups и обновить Dockerfile; зато SSR получает контент напрямую.
- **Next step:** Step 3 — выбрать БД.

### Step 3. База данных: Postgres + pgvector

- **Hypothesis:** SQLite достаточно для портфолио.
- **Check:** Payload DB adapters, RAG requirements, pgvector docs, jobs queue.
- **Finding:** SQLite не даёт нормального vector search; MongoDB требует Atlas/векторного индекса. Postgres + pgvector — единственный путь, где контент Payload и embeddings лежат в одной БД.
- **Decision:** `@payloadcms/db-postgres` + уже существующий Postgres пользователя с готовым pgvector. В dev — `push`, в prod — миграции. Нужен только `DATABASE_URL` (и доступ к БД из контейнера приложения).
- **Consequence:** новый Postgres-сервис не поднимаем; появляется шаг `payload migrate:create` и `prodMigrations`.
- **Next step:** Step 4 — файлы.

### Step 4. Хранение файлов

- **Hypothesis:** локальный `staticDir` в Docker-контейнере достаточен.
- **Check:** Payload production deployment docs; standalone; Dokploy volumes.
- **Finding:** файловая система контейнера эфемерна. Payload поддерживает `@payloadcms/storage-s3` и постоянные volume.
- **Decision:** production — S3-совместимое хранилище (MinIO/R2/S3) через `@payloadcms/storage-s3`; local dev — `staticDir` на диске. Если S3 нет — named volume `media`/`documents`.
- **Consequence:** нужны `S3_*` env; URL файлов будет отдавать S3/CDN, а не Next.
- **Next step:** Step 5 — модель контента.

### Step 5. Модель контента

- **Hypothesis:** можно один в один перенести zod-схемы в Payload.
- **Check:** `packages/schemas/src/article.ts`, `case.ts`, текущий markdown-рендер.
- **Finding:** `content` — Markdown-строка, которую рендерит `react-markdown` + GFM. Переход на Lexical сломал бы текущий рендер и потребовал бы конвертер. `coverImage`/`previewImageSrc` — строки, а Payload upload отдаёт объект.
- **Decision:**
  - v1: `content` — `textarea` с Markdown (сохраняем рендер).
  - `coverImage`/`previewImage` — upload relationship на `media`; SSR маппит в `.url`.
  - `articles`: `slug` (unique), `title`, `description`, `subtitle`, `date`, `readTime`, `category`, `content`, `coverImage`, `linkedinHref`, `telegramHref`, `versions.drafts`.
  - `cases`: `slug`, `title`, `role`, `description`, `fullTitle`, `subtitle`, `actions[]`, `meta` group, `problem`, `solution`, `results`, `logo`, `previewImage`, `previewCaption`.
  - `media`: upload (`image/*`), `alt`, image sizes.
  - `documents`: upload (`pdf`, `docx`, `txt`, `md`), `title`, `visibility`, `processingStatus`, `chunkCount`, `processingError`, `extractedText`.
  - `users`: auth + `roles: admin | editor`.
  - `rag-chunks`: скрытая коллекция или raw-таблица (см. Step 7).
- **Consequence:** фронтовые пропсы не меняются, меняется только `server-api.ts`.
- **Next step:** Step 6 — SSR.

### Step 6. Переключение SSR на Local API

- **Hypothesis:** оставить tRPC и научить Nest читать Payload.
- **Check:** `apps/frontend/src/lib/server-api.ts`, `packages/api`, `apps/backend/src/db`.
- **Finding:** Nest хранит `db.json`; дублирование Payload → Nest → tRPC добавит второй источник правды и лишний HTTP-хоп.
- **Decision:** `server-api.ts` читает Payload через `getPayload({ config })` и `payload.find(...)`. Сигнатуры `getArticlesServer`, `getCasesServer`, `getArticleBySlugServer`, `getCaseBySlugServer` сохраняются. На время миграции — env-флаг `CONTENT_SOURCE=payload|trpc`.
- **Consequence:** tRPC-контент становится мёртвым кодом после cutover; удаляем отдельным шагом.
- **Next step:** Step 7 — RAG.

### Step 7. RAG-пайплайн

- **Hypothesis:** встроенного RAG в OSS Payload достаточно.
- **Check:** Payload Enterprise AI docs, Jobs Queue docs, community `payloadcms-vectorize`.
- **Finding:** auto-embedding — Enterprise. OSS даёт jobs, hooks и Postgres. Community-плагин `payloadcms-vectorize` — 0.x и тестировался на 3.69, рискован для 3.94.
- **Decision:** свой минимальный пайплайн:
  - `documents.afterChange` → `payload.jobs.queue({ task: 'rag-ingest', input: { sourceType: 'document', sourceId } })`.
  - Job: скачать файл → извлечь текст (`unpdf` для PDF, `mammoth` для DOCX, raw для txt/md) → нормализовать → чанки 800–1200 символов с overlap 15% → embeddings батчами.
  - Embeddings: OpenRouter `POST https://openrouter.ai/api/v1/embeddings`, модель `openai/text-embedding-3-small`, 1536 измерений (OpenRouter поддерживает embeddings; проверено по docs). Env: `OPENROUTER_API_KEY`, `EMBEDDINGS_MODEL`, `EMBEDDINGS_DIMENSIONS`. Чат — OpenRouter chat completions: прямой SSE-парсинг через `fetch` (без дополнительной AI SDK provider-зависимости), стрим отдаётся в `createUIMessageStream`.
  - Хранение: raw-таблица `rag_chunks` (`embedding vector(1536)`, HNSW `vector_cosine_ops`), создаётся миграцией Payload. Не хранить вектор в `json`-поле Payload.
  - Поиск: `POST /api/rag/search` → embed query → `ORDER BY embedding <=> $1 LIMIT k` + фильтр `visibility`.
  - Статьи/кейсы: та же задача `rag-ingest` с `sourceType: 'article' | 'case'`; индексируются только `_status = published`.
  - Jobs runner: `autoRun: [{ cron: '* * * * *', queue: 'rag' }]` в `payload.config.ts` (Docker — long-running Node, не serverless). Не использовать `payload jobs:run` в standalone-образе: CLI/tsx не попадают в output.
- **Consequence:** нужны ключ embeddings и минимум одна миграция с raw SQL; PDF-парсинг ограничить 20–30 МБ.
- **Next step:** Step 8 — вывод старого контура.

### Step 8. Вывод NestJS/tRPC из контентного контура

- **Hypothesis:** можно удалить всё сразу.
- **Check:** `apps/backend/src/db`, `trpc`, `packages/api`, `packages/schemas`, `/api/chat` proxy.
- **Finding:** Nest нужен только для мокового `/ai-chat`; контентные процедуры после Step 6 не используются.
- **Decision:** поэтапно:
  1. Оставить Nest и `db.json` как fallback, пока `CONTENT_SOURCE=trpc`.
  2. После стабильного Payload — удалить `articles`/`cases` из `packages/api`, `DbModule`/`TrpcModule`, `db.json`.
  3. Перенести чат/RAG в `/api/chat` (Next) и вывести Nest из эксплуатации.
- **Consequence:** меньше сервисов, но необратимо; делать только после зелёного Payload-деплоя.
- **Next step:** Step 9 — деплой и безопасность.

### Step 9. Docker, Dokploy, безопасность

- **Hypothesis:** текущий Dockerfile подойдёт без изменений.
- **Check:** Dockerfile, `next.config.ts`, Payload deployment docs, `prodMigrations`.
- **Finding:** нужны `withPayload`, `@payload-config`, `(payload)` route group, `prodMigrations`, S3 env, persistent media. CLI миграций в standalone нет.
- **Decision:**
  - `next.config.ts`: `export default withPayload(nextConfig)`; сохранить `output: "standalone"`.
  - `payload.config.ts`: `admin.importMap.baseDir = path.resolve(dirname)` (где `dirname = apps/frontend/src`), `typescript.outputFile = src/payload-types.ts`, `serverURL` из env.
  - `db: postgresAdapter({ pool, prodMigrations: migrations })` — миграции выполняются на старте контейнера.
  - Docker: `node:24.22.3-alpine`, healthcheck без изменений; media/documents — volume или S3.
  - `robots.ts`: `Disallow: /admin`, `Disallow: /api/`.
  - `PAYLOAD_SECRET` ≥ 32 символов; доступ к `documents` — только admin; `media` — public read.
- **Consequence:** деплой становится stateful (БД + storage); нужен backup Postgres.
- **Next step:** реализация Phase 0.

## Current Plan

1. **Phase 0 — upgrade + Payload skeleton** (отдельный PR)
   - Why now: без Next 16.4.5+ Payload не установится.
   - Depends on: nothing.
   - Artifact: `apps/frontend/package.json` (Next 16.4.6, React 19.3.1, payload 3.94.2, `@payloadcms/next`, `@payloadcms/db-postgres`, `graphql`, `@payloadcms/richtext-lexical`, `@payloadcms/storage-s3`), `src/payload.config.ts`, `src/collections/Users.ts`, `src/app/(payload)/**`, `next.config.ts`, `tsconfig.json`, `src/migrations/**`.
   - Validation: `pnpm install`, `pnpm --filter frontend lint`, `pnpm --filter frontend build`, `/admin` создаёт первого пользователя.
   - Stop condition: админка открывается, сайт не изменился, сборка Docker проходит.

2. **Phase 1 — route groups + контент**
   - Why now: нужен отдельный root layout для Payload.
   - Depends on: Phase 0.
   - Artifact: перенос сайта в `src/app/(site)/` (`layout.tsx`, `page.tsx`, `not-found.tsx`, `globals.css`, `(ai)`, `(articles)`, `(works)`, `chat`), коллекции `Articles`, `Cases`, `Media`, seed-скрипт из `apps/backend/data/db.json`, `server-api.ts` на Local API.
   - Validation: все публичные страницы совпадают визуально; статьи/кейсы читаются из Postgres; `CONTENT_SOURCE=trpc` возвращает старое поведение.
   - Stop condition: контент редактируется в `/admin`, SSR отдаёт изменения без рестарта.

3. **Phase 2 — медиа и деплой**
   - Why now: без постоянного storage загрузки теряются.
   - Depends on: Phase 1.
   - Artifact: `@payloadcms/storage-s3` конфиг, media volume fallback, Docker env, `prodMigrations`, Dokploy Postgres/volume.
   - Validation: перезапуск контейнера не теряет файлы; миграции применяются на старте.
   - Stop condition: production-like Docker-запуск с Postgres + S3/volume.

4. **Phase 3 — документы и RAG ingestion**
   - Why now: контент и storage уже стабильны.
   - Depends on: Phase 2.
   - Artifact: `Documents` collection, `rag-ingest` task, `rag_chunks` миграция, extraction (`unpdf`, `mammoth`), embeddings client, `autoRun`.
   - Validation: PDF 10–20 МБ → `processingStatus=ready`, `chunkCount>0`, `rag_chunks` заполнена; повторная загрузка не плодит дубли.
   - Stop condition: документ можно загрузить в админке и найти через SQL/поиск.

5. **Phase 4 — RAG в чате**
   - Why now: поисковый слой готов.
   - Depends on: Phase 3.
   - Artifact: `/api/rag/search`, обновлённый `/api/chat` на `streamText` + контекст, цитаты/attachments.
   - Validation: вопрос по загруженному PDF даёт ответ с источником; без контекста — честный отказ.
   - Stop condition: чат отвечает по документам и статьям.

6. **Phase 5 — вывод Nest/tRPC**
   - Why now: только после полного parity.
   - Depends on: Phase 4.
   - Artifact: удаление `apps/backend`, `packages/api`, `packages/schemas` (или оставить только общие не-контентные типы), обновление `AGENTS.md`, `ecosystem.config.cjs`, Docker.
   - Validation: `pnpm pm2:build`, полный smoke.
   - Stop condition: один сервис — `apps/frontend` + Postgres + storage.

## Conflict Check

- **Status:** есть 6 конфликтов, все разрешимы в Phase 0–2.
- **1. Два root layout.** `src/app/layout.tsx` и `(payload)/layout.tsx` не могут быть одновременно корневыми для одних и тех же URL. Решение: перенести сайт в `(site)`.
- **2. `/api` catch-all.** `(payload)/api/[...slug]` и существующие `api/chat`, `api/health`. Next выбирает статические сегменты раньше dynamic; проверить smoke-тестом. Если конфликт — вынести Payload API на `/cms-api` через `routes.api`.
- **3. Standalone + CLI.** В `.next/standalone` нет `payload` CLI/`tsx`. Решение: `prodMigrations` для миграций и `autoRun` для jobs; не вызывать `payload migrate`/`payload jobs:run` в runtime-образе.
- **4. Postgres push vs migrations.** В dev — `push`, в prod — только миграции. Не смешивать на одной БД.
- **5. Двойной источник правды.** Пока `CONTENT_SOURCE` переключается, Payload и `db.json` расходятся. Решение: seed один раз, флаг на период cutover, затем удалить tRPC-контент.
- **6. Upload URL vs Next Image.** `media.url` может быть S3/CDN. Проверить `next.config.ts:images.remotePatterns` и `remote-image`; при необходимости добавить hostname.

## Decisions (подтверждено пользователем)

1. **Postgres:** уже поднят в инфраструктуре пользователя, pgvector и всё необходимое есть. Пользователь передаст `DATABASE_URL`. Новый сервис не создаём.
2. **Storage:** S3/MinIO/R2 через `@payloadcms/storage-s3`. Нужны endpoint/bucket/keys.
3. **Embeddings/LLM:** OpenRouter для embeddings и чата. Embeddings: `openai/text-embedding-3-small`, 1536. Нужен `OPENROUTER_API_KEY` и выбранная chat-модель.
4. **Scope:** статьи + кейсы + документы в первом релизе.
5. **NestJS:** оставляем как fallback до parity, затем выводим.

## Open Questions

1. **Env:** `DATABASE_URL`, `OPENROUTER_API_KEY`, S3 endpoint/bucket/keys, предпочтительная chat-модель OpenRouter.
2. **Доступ:** один admin или несколько редакторов с ролями?
3. **Локальный Node:** на машине `v24.14.1`, Payload 3.94.2 требует `^24.22.3`. Нужно обновить локальный Node (nvm/fnm/asdf) или валидировать только в Docker.

## Next Action

Обновить локальный Node до `24.22.3+`, создать ветку `feat/payload-cms` (или worktree, чтобы не трогать текущие незакоммиченные изменения) и выполнить Phase 0: обновление Next/React + скелет Payload + `/admin` + Docker-сборка.

## Implementation Status (2026-11-25)

Реализовано в ветке `feat/payload-cms`:

- Phase 0: Next `16.4.6`, React `19.3.1`, Payload `3.94.2`, `@payload-config`, `withPayload`, `type: module` (обход CLI/undici bug), Docker `node:24.22.3-alpine`.
- Phase 1: route groups `(site)`/`(payload)`, коллекции `Users`, `Articles`, `Cases`, `Media`, `Documents`, seed из `apps/backend/data/db.json`, SSR через Payload Local API с `CONTENT_SOURCE=trpc` fallback.
- Phase 2: `@payloadcms/storage-s3` (`alwaysInsertFields`, MinIO/R2/AWS), S3/локальные `media`/`documents`, `prodMigrations`.
- Phase 3: `rag-ingest` job, PDF/DOCX/TXT/MD extraction, OpenRouter embeddings, raw `rag_chunks` + HNSW, `autoRun`.
- Phase 4: `/api/rag/search`, `/api/chat` на OpenRouter chat completions + RAG-контекст, attachments для статей/кейсов.
- Auth layer: passwordless Telegram OTP для `/admin`, 6-значный код, rate-limit, 5 попыток → бессрочная блокировка, `/unblock` через Telegram webhook, серверные сессии в `telegram-sessions`, кастомная auth strategy Payload.
- Article automation: коллекция `article-topics`, job `article-generate`, команды `appctl articles:status` / `articles:generate`; генерация English Markdown, auto-publish по флагу темы, RAG через общий `afterChange` hook.

Проверено локально:

- `payload generate:types`, `generate:importmap`, `migrate:create`, `migrate`, `seed`.
- `tsc --noEmit`, `eslint` (0 errors), `next build --webpack` без `DATABASE_URL`/`PAYLOAD_SECRET`.
- Standalone-сервер: `/`, `/articles`, `/cases/[slug]`, `/admin` (login + dashboard), `/api/health`.
- RAG pipeline с локальным mock OpenRouter: документ → `processingStatus=ready`, `chunkCount>0`, `rag_chunks` заполнена, `/api/rag/search` и `/api/chat` отвечают.
- Честный отказ без ключа: `/api/chat` → `OPENROUTER_API_KEY is not configured`, `/api/rag/search` → 503.
- Telegram login с локальным mock Telegram API: отправка кода, вход, `/api/users/me`, logout, 5 неверных кодов → lock, `/unblock` → разблокировка, rate-limit 429.

Осталось для production:

- Передать `DATABASE_URL`, `PAYLOAD_SECRET`, S3 credentials, `OPENROUTER_API_KEY`, выбрать `OPENROUTER_CHAT_MODEL`.
- Настроить Telegram-бота: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_ADMIN_CHAT_ID`, `TELEGRAM_ADMIN_EMAIL`, `TELEGRAM_WEBHOOK_SECRET`; выполнить `pnpm telegram:set-webhook`.
- Docker-образ собран и smoke-tested локально (`node:24.22.3-alpine`, ~423 MB, `/admin` + login + 404 + media upload); повторить сборку на целевом хосте (webpack ~1–2 ГБ RAM).
- Создать первого admin в production через `SEED_ADMIN_EMAIL` (пароль не создаётся; вход только по коду из Telegram).
- Проверить загрузку в реальный S3/MinIO/R2 (ACL/prefix/signed URLs) и RAG на реальном `OPENROUTER_API_KEY`/модели.
- Настроить backup Postgres; не запускать несколько реплик одновременно на первом старте (миграции).

## Runbook

```bash
# 1. Локальная БД с pgvector
docker run -d --name payload-pg -p 5433:5432 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=payload_cms \
  pgvector/pgvector:pg17

# 2. Env (apps/frontend/.env)
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/payload_cms
PAYLOAD_SECRET=<openssl rand -hex 32>
OPENROUTER_API_KEY=...
OPENROUTER_CHAT_MODEL=openai/gpt-4o-mini
TELEGRAM_BOT_TOKEN=<from @BotFather>
TELEGRAM_BOT_USERNAME=<bot username without @>
TELEGRAM_ADMIN_CHAT_ID=<your chat id>
TELEGRAM_ADMIN_EMAIL=admin@example.com
TELEGRAM_WEBHOOK_SECRET=<openssl rand -hex 32>

# 3. Миграции + seed + запуск
pnpm migrate
SEED_ADMIN_EMAIL=admin@example.com pnpm seed
pnpm telegram:set-webhook   # production HTTPS URL required
pnpm dev:frontend
# /admin — получить код в Telegram, ввести 6 цифр
# при блокировке — отправить /unblock боту
```

При изменении коллекций:

```bash
pnpm migrate:create   # сгенерировать миграцию
pnpm migrate          # применить локально
pnpm generate:types
```

`rag_chunks.embedding` зафиксирован на `vector(1536)`. При смене модели/размерности нужно изменить `EMBEDDINGS_DIMENSIONS`, миграцию колонки и переиндексировать документы.

### AI article automation

- Очередь тем: коллекция `article-topics` (`/admin` → **Automation → Article Topics**).
- Поля темы: `title`, `brief`, `category`, `language`, `publish`, `status`, `runAt`, `attempts`, `lastError`, `model`, `article`.
- Job `article-generate` в очереди `articles` берёт самую старую тему со статусом `queued` и `runAt <= now`.
- По умолчанию `publish=true`: статья сразу публикуется и попадает в RAG через обычный `afterChange` hook. Для ревью выключите `publish` у темы — будет создан draft.
- Расписание: `ARTICLE_AUTOMATION_CRON`, по умолчанию `0 9 * * 1` (понедельник 09:00 UTC).
- Автоматизация включается `ARTICLE_AUTOMATION_ENABLED=true`; ручной запуск через `appctl articles:generate` работает и при выключенном расписании.
- Модель: `ARTICLE_AUTOMATION_MODEL` (fallback `OPENROUTER_CHAT_MODEL`), лимит токенов `ARTICLE_AUTOMATION_MAX_TOKENS`.
- Промпт запрещает выдумывать работодателей, клиентов, метрики и даты; ведущий H1 с названием статьи удаляется, дубликаты заголовков пропускаются.
- Статусы: `queued` → `processing` → `done` / `failed` / `skipped`. Чтобы повторить `failed`/`skipped`, верните статус в `queued`.

```bash
docker exec <container> appctl articles:status
docker exec <container> appctl articles:generate
docker exec <container> appctl articles:generate --topic <id>
```

### Topic radar

- Источники: Google Search Console (нужен service account), Hacker News front page, Reddit top weekly (`r/programming`, `r/webdev`, `r/node`, `r/PostgreSQL`, `r/devops`, `r/ExperiencedDevs`), GitHub repos created за 14 дней.
- Pipeline: сигналы → дедупликация → LLM-скоринг → `article-topics` → writer.
- Модель не придумывает источники: каждый кандидат обязан ссылаться на `signalId` из входного набора; неизвестные id отбрасываются.
- У темы сохраняются `source`, `sourceUrl`, `score`, `rationale`, `signal` — видно, откуда она взялась.
- `ARTICLE_RADAR_AUTO_QUEUE=true` — полностью автоматически: тема сразу `queued`, writer публикует.
- `ARTICLE_RADAR_AUTO_QUEUE=false` — тема создаётся как `proposed`; редактор меняет статус на `queued`.
- Расписание: `ARTICLE_RADAR_CRON`, по умолчанию `0 9 * * 0` (воскресенье 09:00 UTC), writer — понедельник 09:00.
- Порог и лимит: `ARTICLE_RADAR_MIN_SCORE` (75), `ARTICLE_RADAR_MAX_TOPICS` (1).

```bash
docker exec <container> appctl radar:status
docker exec <container> appctl radar:run
```

Search Console setup:

1. Google Cloud Console → новый проект → включить **Google Search Console API**.
2. IAM → Service Accounts → создать service account → JSON key.
3. Search Console → Settings → Users and permissions → добавить email service account с доступом **Full** или **Restricted**.
4. Env:
   ```env
   GSC_SITE_URL=sc-domain:letnull19a.com
   GOOGLE_SERVICE_ACCOUNT_EMAIL=...@....iam.gserviceaccount.com
   GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   ```
   Для URL-prefix property используйте `GSC_SITE_URL=https://letnull19a.com/`.
5. Без этих переменных radar просто пропускает GSC и работает на внешних трендах.

### Telegram bot setup

1. Create a bot via **@BotFather** and copy the token into `TELEGRAM_BOT_TOKEN`.
2. Send `/start` to the bot, then read your chat id:
   `https://api.telegram.org/bot<TOKEN>/getUpdates` → `message.chat.id`.
   Put it in `TELEGRAM_ADMIN_CHAT_ID` (or in the admin user's `telegramChatId` field).
3. Set `TELEGRAM_ADMIN_EMAIL` to the owner account email (fallback: first admin).
4. Set `TELEGRAM_ADMIN_CHAT_ID` and `TELEGRAM_WEBHOOK_SECRET`.
5. In production (HTTPS), run `pnpm telegram:set-webhook` once.
6. Set `TELEGRAM_BOT_USERNAME` to show the bot link and `/unblock` hint on the login page.

Login policy defaults:

- Code TTL: 5 minutes.
- Resend cooldown: 60 seconds.
- Max codes per hour: 10.
- Max failed attempts: 5.
- After 5 failures the account is locked **indefinitely**; only `/unblock` from the configured Telegram chat clears it.
- Sessions: HttpOnly cookie + HMAC-hashed token in `telegram-sessions`, TTL 7 days.

### Container management commands (`appctl`)

Официальная документация NestJS не содержит runtime-команд в ядре: `nest` CLI — это build/scaffold, а для CLI-приложений предлагается `nest-commander` или standalone application context (`NestFactory.createApplicationContext`). Управляемое состояние (auth/Payload) живёт в frontend-контейнере, поэтому команды собраны туда, а не в legacy NestJS backend.

Образ содержит `appctl-client.mjs` и entrypoint `appctl`:

```bash
docker exec <container> appctl auth:status
docker exec <container> appctl auth:send-code
docker exec <container> appctl auth:reset-limits --force
docker exec <container> appctl auth:clear-codes
docker exec <container> appctl sessions:list
docker exec <container> appctl sessions:revoke --all
docker exec <container> appctl sessions:revoke --id <id>
docker exec <container> appctl rate-limit:reset
docker exec <container> appctl telegram:set-webhook
docker exec <container> appctl migrate
```

- `appctl` — локальный Node-клиент к защищённому `/api/internal/ctl` в работающем сервере (secret `ADMIN_CLI_SECRET` или `PAYLOAD_SECRET`). Он управляет именно запущенным процессом, включая in-memory rate-limit.
- `auth:send-code` отправляет новый код в Telegram, не требует UI.
- `auth:reset-limits` сбрасывает attempts/lock/codes/sessions **и** in-memory rate-limit; по умолчанию **отказывает**, чтобы сохранить правило «разблокировка только через Telegram». Для аварийного доступа: `--force` или `ADMIN_CLI_ALLOW_UNLOCK=true`.
- `rate-limit:reset` очищает только in-memory HTTP-лимиты, не снимая блокировку.
- `sessions:revoke` немедленно отзывает сессии в БД; running-сервер увидит это на следующем запросе.
- `migrate` применяет миграции из собранного массива; в обычном деплое миграции уже применяются `prodMigrations` на старте.
- Сервер должен быть запущен: команды рассчитаны на `docker exec` в работающий контейнер, не на `docker run --rm`.
