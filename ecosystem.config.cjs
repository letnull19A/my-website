// pm2 ecosystem — backend (NestJS Fastify) + frontend (Next.js SSR, next start)
// Запуск: pnpm pm2:start  |  pnpm pm2:status  |  pnpm pm2:logs

module.exports = {
  apps: [
    {
      name: "backend",
      cwd: "apps/backend",
      script: "dist/main.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "500M",
      env: {
        NODE_ENV: "production",
        PORT: 4000,
        HOST: "0.0.0.0",
      },
    },
    {
      // Next.js SSR + Payload (next start, порт 3000). PAYLOAD_SECRET/DATABASE_URL,
      // S3/OpenRouter and TELEGRAM_* env must be present in the PM2 process environment.
      name: "frontend",
      cwd: "apps/frontend",
      script: "node_modules/next/dist/bin/next",
      args: ["start", "-p", "3000", "-H", "0.0.0.0"],
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        HOSTNAME: "0.0.0.0",
        CONTENT_SOURCE: "payload",
      },
    },
  ],
};

