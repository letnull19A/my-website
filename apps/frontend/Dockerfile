# Stage 1: Build frontend (SSR, standalone) — supports both repo root and apps/frontend as build context
FROM node:24.22.3-alpine AS builder

WORKDIR /app

RUN apk add --no-cache git && npm install -g pnpm@11

COPY . /tmp/context

ARG GIT_REPO=https://github.com/letnull19A/my-website.git
ARG GIT_REF=""
# Baked into the client bundle at build time (NEXT_PUBLIC_* are inlined by Next.js).
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ARG NEXT_PUBLIC_SITE_URL=https://letnull19a.github.io/my-website
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}
ENV NEXT_TELEMETRY_DISABLED=1

RUN set -e; \
    if [ -f /tmp/context/pnpm-workspace.yaml ]; then \
      echo "[builder] Root context detected — using it"; \
      cp -a /tmp/context/. /app/ 2>/dev/null || cp -a /tmp/context/* /app/ 2>/dev/null || true; \
    else \
      if [ -n "$GIT_REF" ]; then \
        echo "[builder] App context detected — cloning $GIT_REPO branch $GIT_REF"; \
        rm -rf /tmp/repo && \
        git clone --depth 1 --branch "$GIT_REF" "$GIT_REPO" /tmp/repo 2>&1 || \
          (echo "[builder] Branch $GIT_REF not found, cloning default branch" && rm -rf /tmp/repo && git clone --depth 1 "$GIT_REPO" /tmp/repo); \
      else \
        echo "[builder] App context detected — cloning $GIT_REPO default branch"; \
        rm -rf /tmp/repo && git clone --depth 1 "$GIT_REPO" /tmp/repo; \
      fi; \
      cp -a /tmp/repo/. /app/ 2>/dev/null || cp -a /tmp/repo/* /app/ 2>/dev/null || true; \
      echo "[builder] Cloned repo to /app"; \
      ls -la /app | head -n 20; \
    fi; \
    ls -la /app/pnpm-workspace.yaml /app/packages 2>&1 | head -n 20; \
    test -f /app/pnpm-workspace.yaml || (echo "ERROR: pnpm-workspace.yaml not found. Ensure Docker build context is repository root (docker build -f apps/frontend/Dockerfile .) . In Dokploy set Build Context to '.' and Dockerfile to 'apps/frontend/Dockerfile'. You can also set GIT_REF build-arg to the branch to clone for app-context fallback." && exit 1)

RUN pnpm install --frozen-lockfile --dangerously-allow-all-builds 2>&1 | tail -n 20

# webpack-сборка вместо Turbopack по умолчанию: ей нужно в разы меньше
# RAM (Turbopack требует >1.3 ГБ и падает на небольших билд-хостах),
# результат (standalone-сервер) идентичен.
RUN pnpm --filter @my-website/schemas build && \
    pnpm --filter @my-website/api build && \
    pnpm --filter frontend exec next build --webpack && \
    rm -rf /app/apps/frontend/.next/cache \
           /app/apps/frontend/.next/standalone/apps/frontend/.next/cache \
           /app/apps/frontend/.next/standalone/apps/frontend/.next/dev/cache && \
    npm uninstall -g pnpm && \
    npm cache clean --force && \
    rm -rf /root/.local/share/pnpm /root/.cache

# Stage 2: Minimal Node SSR runtime (Next.js standalone server)
FROM node:24.22.3-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# sharp renders article cover SVGs (text) through libvips/librsvg, which needs
# fontconfig and at least one font family in the runtime image.
RUN apk add --no-cache fontconfig ttf-dejavu

# Payload runtime configuration. Provide these from Dokploy / docker run:
#   PAYLOAD_SECRET (>= 32 chars), DATABASE_URL, SITE_URL,
#   S3_BUCKET/S3_ENDPOINT/S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY,
#   OPENROUTER_API_KEY, OPENROUTER_CHAT_MODEL,
#   TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID, TELEGRAM_WEBHOOK_SECRET,
#   TELEGRAM_ADMIN_EMAIL, TELEGRAM_BOT_USERNAME.
# CONTENT_SOURCE=trpc keeps the legacy NestJS API as the SSR data source.
ENV CONTENT_SOURCE=payload

# Local upload fallback (used only when S3_BUCKET is empty).
ENV MEDIA_DIR=/app/media
ENV DOCUMENTS_DIR=/app/documents
RUN mkdir -p /app/media /app/documents

# Legacy tRPC backend URL for CONTENT_SOURCE=trpc (server-side only).
ENV API_URL=http://localhost:4000

# Monorepo standalone layout: server entry lands at apps/frontend/server.js
COPY --from=builder /app/apps/frontend/.next/standalone ./
COPY --from=builder /app/apps/frontend/.next/static ./apps/frontend/.next/static
COPY --from=builder /app/apps/frontend/public ./apps/frontend/public
COPY apps/frontend/docker/appctl-client.mjs ./apps/frontend/appctl-client.mjs

# One image, two modes: `server` (default) or `appctl <command>`.
COPY apps/frontend/docker/appctl.sh /usr/local/bin/appctl
RUN chmod +x /usr/local/bin/appctl

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health | grep -q '"status":"ok"' || exit 1

ENTRYPOINT ["/usr/local/bin/appctl"]
CMD ["server"]
