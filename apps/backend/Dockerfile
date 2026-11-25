FROM node:24-alpine AS builder

WORKDIR /app

RUN apk add --no-cache git && npm install -g pnpm@11

# Dokploy may use either repo root or apps/backend as build context.
# We copy whatever context we get to /tmp/context and detect.
COPY . /tmp/context

ARG GIT_REPO=https://github.com/letnull19A/my-website.git
ARG GIT_REF=""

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
    test -f /app/pnpm-workspace.yaml || (echo "ERROR: pnpm-workspace.yaml not found. Ensure Docker build context is repository root (docker build -f apps/backend/Dockerfile .) . In Dokploy set Build Context to '.' and Dockerfile to 'apps/backend/Dockerfile'. You can also set GIT_REF build-arg to the branch to clone for app-context fallback." && exit 1)

RUN pnpm install --frozen-lockfile --dangerously-allow-all-builds 2>&1 | tail -n 20

RUN pnpm --filter @my-website/schemas build && \
    pnpm --filter @my-website/api build

# Run the backend with the Nest CLI inside the container.
ENV PATH="/app/apps/backend/node_modules/.bin:${PATH}"
WORKDIR /app/apps/backend
RUN nest build

# ---------------------------------------------------------------------------
# Nest CLI management image.
#
# The production runtime stays lean and uses `node dist/main.js`. This target
# keeps the Nest CLI, source and dev dependencies so backend commands can run
# in a container:
#
#   docker build --target tools -f apps/backend/Dockerfile -t my-website-backend-tools .
#   docker run --rm my-website-backend-tools info
#   docker run --rm my-website-backend-tools build
#   docker run --rm -it -p 4000:4000 my-website-backend-tools start
#   docker run --rm -it -p 4000:4000 -p 9229:9229 my-website-backend-tools start --debug 0.0.0.0:9229 --watch
#   docker run --rm my-website-backend-tools generate module users
#
# For `generate` or exporting `dist`, mount the relevant host directory.
# ---------------------------------------------------------------------------
FROM builder AS tools

ENV NODE_ENV=development
EXPOSE 4000 9229

RUN test -x /app/apps/backend/node_modules/.bin/nest

ENTRYPOINT ["nest"]
CMD ["start"]

# ---------------------------------------------------------------------------
# Production runtime: only compiled output and production dependencies.
# ---------------------------------------------------------------------------
FROM node:24-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

# Copy workspace manifests for pnpm prod install in runner (ensures correct pnpm virtual store)
COPY --from=builder /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder /app/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/backend/package.json ./apps/backend/package.json
# Copy built artifacts
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --from=builder /app/apps/backend/data ./apps/backend/data

RUN npm install -g pnpm@11 && pnpm install --frozen-lockfile --prod --ignore-scripts 2>&1 | tail -n 20

WORKDIR /app/apps/backend

EXPOSE 4000

CMD ["node", "dist/main.js"]
