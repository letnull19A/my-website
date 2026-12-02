import type { Migration, Payload } from 'payload';

import type { ArticleTopic, TelegramSession, User } from '@/payload-types';

import { getAdminChatId, getTelegramAdminUser } from '@/lib/auth/telegram/admin-user';
import { sendLoginCode } from '@/lib/auth/telegram/api';
import {
  createLoginCode,
  deleteCode,
  deleteUserCodes,
  getActiveCode,
} from '@/lib/auth/telegram/codes';
import { getTelegramConfig, getTelegramPolicy } from '@/lib/auth/telegram/config';
import { isUserLocked, resetLoginLock } from '@/lib/auth/telegram/lock';
import { deleteUserSessions } from '@/lib/auth/telegram/sessions';
import { setTelegramWebhook } from '@/lib/auth/telegram/setup';
import { ARTICLE_QUEUE } from '@/jobs/article-generate';
import { ensureArticleCover } from '@/lib/articles/cover';
import { TOPIC_RADAR_QUEUE, getTopicRadarCron } from '@/jobs/topic-radar';
import { getRadarModel } from '@/lib/radar/score';
import { isSearchConsoleConfigured } from '@/lib/radar/search-console';
import { migrations } from '@/migrations';
import { resetRateLimits } from '@/lib/rate-limit';

export class AdminCliError extends Error {}

export const ADMIN_CLI_HELP = `Portfolio CMS control

Usage:
  appctl <command> [options]

Auth:
  auth:status                 Show lock, attempts, codes and sessions
  auth:send-code              Send a fresh login code to the owner's Telegram
  auth:reset-limits [--force] Reset login attempts/lock, codes, sessions and in-memory limits
  auth:clear-codes            Invalidate pending login codes

Admin:
  admin:create [--email <email>] [--chat-id <id>] [--name <name>]
                              Create the first admin; only when no users exist

Articles:
  articles:status             Show the AI article topic queue
  articles:generate [--topic <id>]
                              Queue the next AI article generation
  articles:covers [--limit <n>] [--force]
                              Generate branded covers for articles without one

Radar:
  radar:status                Show topic radar config and recent discoveries
  radar:run                   Queue a topic radar scan now

Sessions:
  sessions:list               List active sessions
  sessions:revoke --all       Revoke every session for the owner
  sessions:revoke --id <id>   Revoke one session

Rate limits:
  rate-limit:reset            Clear in-memory HTTP rate-limit buckets now

Telegram:
  telegram:set-webhook        Register /api/telegram/webhook with Telegram

Database:
  migrate                     Apply pending Payload migrations

Run against the running container:
  docker exec <container> appctl auth:status

The Telegram-only unlock policy is enforced by default. auth:reset-limits
requires --force or ADMIN_CLI_ALLOW_UNLOCK=true.`;

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function flagValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  return args[index + 1];
}

function formatDate(value: null | string | undefined): string {
  return value ? new Date(value).toISOString() : '-';
}

async function requireAdmin(payload: Payload): Promise<User> {
  const admin = await getTelegramAdminUser(payload);
  if (!admin) {
    throw new AdminCliError(
      'No admin user found. Set TELEGRAM_ADMIN_EMAIL to an existing admin or create one with SEED_ADMIN_EMAIL.',
    );
  }

  return admin;
}

async function authStatus(payload: Payload): Promise<string> {
  const admin = await requireAdmin(payload);
  const policy = getTelegramPolicy();
  const activeCode = await getActiveCode(payload, admin.id);
  const telegram = getTelegramConfig();
  const chatId = getAdminChatId(admin);
  const sessions = await payload.count({
    collection: 'telegram-sessions',
    where: {
      user: { equals: admin.id },
      expiresAt: { greater_than: new Date().toISOString() },
    },
    overrideAccess: true,
  });

  return [
    `Admin:            ${admin.email} (id=${admin.id})`,
    `Roles:            ${(admin.roles ?? []).join(', ') || '-'}`,
    `Locked:           ${isUserLocked(admin) ? 'yes' : 'no'}`,
    `Lock until:       ${formatDate(admin.lockUntil)}`,
    `Login attempts:   ${admin.loginAttempts ?? 0}/${policy.maxAttempts}`,
    `Last login:       ${formatDate(admin.lastLoginAt)}`,
    `Active code:      ${activeCode ? `yes (expires ${formatDate(activeCode.expiresAt)})` : 'no'}`,
    `Active sessions:  ${sessions.totalDocs}`,
    `Telegram chat:    ${chatId || 'NOT CONFIGURED'}`,
    `Bot username:     ${telegram?.botUsername ? `@${telegram.botUsername}` : '-'}`,
    `Telegram config:  ${telegram ? 'ready' : 'NOT CONFIGURED'}`,
  ].join('\n');
}

async function authSendCode(payload: Payload): Promise<string> {
  const telegram = getTelegramConfig();
  if (!telegram) {
    throw new AdminCliError(
      'Telegram login is not configured: TELEGRAM_BOT_TOKEN / TELEGRAM_WEBHOOK_SECRET.',
    );
  }

  const admin = await requireAdmin(payload);
  if (isUserLocked(admin)) {
    throw new AdminCliError(
      'Account is locked. Send /unblock in Telegram (or use auth:reset-limits --force for emergency maintenance).',
    );
  }

  const chatId = getAdminChatId(admin);
  if (!chatId) {
    throw new AdminCliError(
      'Telegram chat is not configured: set TELEGRAM_ADMIN_CHAT_ID or the user telegramChatId field.',
    );
  }

  const policy = getTelegramPolicy();
  const created = await createLoginCode(payload, admin, 'admin-cli');

  try {
    await sendLoginCode(created.code, policy.otpTtlSeconds, chatId);
  } catch (error) {
    await deleteCode(payload, created.id).catch(() => undefined);
    throw new AdminCliError(error instanceof Error ? error.message : String(error));
  }

  return [
    `Login code sent to Telegram chat ${chatId}.`,
    `Expires: ${formatDate(created.expiresAt)}`,
  ].join('\n');
}

async function authResetLimits(payload: Payload, args: string[]): Promise<string> {
  const admin = await requireAdmin(payload);
  const force = hasFlag(args, '--force');
  const allowed = process.env.ADMIN_CLI_ALLOW_UNLOCK === 'true' || force;

  if (!allowed) {
    throw new AdminCliError(
      'Refusing to reset the login lock: unlock is Telegram-only. Use /unblock in Telegram, or pass --force / set ADMIN_CLI_ALLOW_UNLOCK=true for emergency maintenance.',
    );
  }

  const warning =
    force && process.env.ADMIN_CLI_ALLOW_UNLOCK !== 'true'
      ? '[warn] Emergency override: resetting without the Telegram /unblock command.\n'
      : '';

  await resetLoginLock(payload, admin.id);
  const cleared = resetRateLimits();

  return `${warning}Login attempts, lock, codes, sessions and ${cleared} in-memory rate-limit bucket(s) reset for ${admin.email}.`;
}

async function authClearCodes(payload: Payload): Promise<string> {
  const admin = await requireAdmin(payload);
  await deleteUserCodes(payload, admin.id);
  return `Pending login codes cleared for ${admin.email}.`;
}

async function sessionsList(payload: Payload): Promise<string> {
  const admin = await requireAdmin(payload);
  const { docs } = await payload.find({
    collection: 'telegram-sessions',
    where: {
      user: { equals: admin.id },
      expiresAt: { greater_than: new Date().toISOString() },
    },
    sort: '-createdAt',
    limit: 100,
    depth: 0,
    overrideAccess: true,
  });

  if (docs.length === 0) return 'No active sessions.';

  return (docs as TelegramSession[])
    .map(
      (session) =>
        `id=${session.id} created=${formatDate(session.createdAt)} expires=${formatDate(
          session.expiresAt,
        )} lastUsed=${formatDate(session.lastUsedAt)} ip=${session.ip ?? '-'} ua=${(
          session.userAgent ?? '-'
        ).slice(0, 80)}`,
    )
    .join('\n');
}

async function sessionsRevoke(payload: Payload, args: string[]): Promise<string> {
  const admin = await requireAdmin(payload);

  if (hasFlag(args, '--all')) {
    await deleteUserSessions(payload, admin.id);
    return `All sessions revoked for ${admin.email}.`;
  }

  const id = flagValue(args, '--id');
  if (!id) {
    throw new AdminCliError('Use sessions:revoke --all or sessions:revoke --id <session id>.');
  }

  const session = (await payload
    .findByID({
      collection: 'telegram-sessions',
      id,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => null)) as TelegramSession | null;

  const sessionUserId = session
    ? typeof session.user === 'object'
      ? session.user.id
      : session.user
    : null;

  if (!session || String(sessionUserId) !== String(admin.id)) {
    throw new AdminCliError(`Session ${id} not found for ${admin.email}.`);
  }

  await payload.delete({
    collection: 'telegram-sessions',
    id: session.id,
    overrideAccess: true,
  });

  return `Session ${id} revoked.`;
}

async function adminCreate(payload: Payload, args: string[]): Promise<string> {
  const { totalDocs } = await payload.count({
    collection: 'users',
    overrideAccess: true,
  });

  if (totalDocs > 0) {
    throw new AdminCliError(
      `Users already exist (${totalDocs}). Create additional admins in /admin, or point TELEGRAM_ADMIN_EMAIL at an existing admin.`,
    );
  }

  const email = (flagValue(args, '--email') ?? process.env.TELEGRAM_ADMIN_EMAIL ?? '').trim();
  if (!email) {
    throw new AdminCliError(
      'Use admin:create --email <email> (or set TELEGRAM_ADMIN_EMAIL) to create the first admin.',
    );
  }

  const chatId = (flagValue(args, '--chat-id') ?? process.env.TELEGRAM_ADMIN_CHAT_ID ?? '').trim();
  const name = (flagValue(args, '--name') ?? 'Admin').trim() || 'Admin';

  const created = await payload.create({
    collection: 'users',
    data: {
      email,
      name,
      roles: ['admin'],
      telegramChatId: chatId || null,
    },
    overrideAccess: true,
  });

  return [
    `Created admin: ${created.email} (id=${created.id})`,
    `Telegram chat: ${
      chatId || 'NOT CONFIGURED (set TELEGRAM_ADMIN_CHAT_ID or the user telegramChatId field)'
    }`,
  ].join('\n');
}

async function articlesStatus(payload: Payload): Promise<string> {
  const { docs } = await payload.find({
    collection: 'article-topics',
    sort: '-createdAt',
    limit: 10,
    depth: 0,
    overrideAccess: true,
  });

  if (docs.length === 0) {
    return 'No article topics. Add one in /admin → Automation → Article Topics.';
  }

  return (docs as ArticleTopic[])
    .map((topic) => {
      const articleId =
        topic.article && typeof topic.article === 'object' ? topic.article.id : topic.article;

      return [
        `id=${topic.id} status=${topic.status} publish=${topic.publish ? 'yes' : 'no'}`,
        `  title=${topic.title}`,
        `  source=${topic.source ?? 'manual'} score=${topic.score ?? '-'} runAt=${formatDate(
          topic.runAt,
        )} attempts=${topic.attempts ?? 0} article=${articleId ?? '-'}`,
        topic.lastError ? `  error=${topic.lastError.slice(0, 300)}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');
}

async function articlesGenerate(payload: Payload, args: string[]): Promise<string> {
  const topicId = flagValue(args, '--topic')?.trim();

  if (topicId) {
    const topic = (await payload
      .findByID({
        collection: 'article-topics',
        id: topicId,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)) as ArticleTopic | null;

    if (!topic) {
      throw new AdminCliError(`Article topic ${topicId} not found.`);
    }

    if (topic.status === 'processing') {
      throw new AdminCliError(`Article topic ${topicId} is already processing.`);
    }

    if (topic.status === 'done' && topic.article) {
      throw new AdminCliError(`Article topic ${topicId} already produced an article.`);
    }
  }

  const job = await payload.jobs.queue({
    task: 'article-generate',
    input: topicId ? { topicId } : {},
    queue: ARTICLE_QUEUE,
    overrideAccess: true,
  });

  return [
    `Queued article generation job ${job.id}${topicId ? ` for topic ${topicId}` : ''}.`,
    'The articles queue is drained by autoRun within a minute; check articles:status.',
  ].join('\n');
}

async function articlesCovers(payload: Payload, args: string[]): Promise<string> {
  const force = hasFlag(args, '--force');
  const rawLimit = Number.parseInt(flagValue(args, '--limit') ?? '', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

  const { docs } = await payload.find({
    collection: 'articles',
    sort: '-date',
    limit: 200,
    depth: 0,
    ...(force
      ? {}
      : {
          where: {
            and: [
              { coverImage: { exists: false } },
              { coverImageSrc: { exists: false } },
            ],
          },
        }),
    overrideAccess: true,
  });

  const targets = docs.slice(0, limit);
  if (targets.length === 0) {
    return force
      ? 'No articles found.'
      : 'Every article already has a cover. Use --force to regenerate.';
  }

  const lines: string[] = [];
  let created = 0;
  let failed = 0;

  for (const article of targets) {
    try {
      const result = await ensureArticleCover(payload, article, { force });
      if (result.status === 'created') {
        created += 1;
        lines.push(`id=${article.id} slug=${article.slug} cover=media:${result.mediaId}`);
      } else {
        lines.push(`id=${article.id} slug=${article.slug} cover=skipped`);
      }
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      lines.push(`id=${article.id} slug=${article.slug} cover=failed (${message.slice(0, 200)})`);
    }
  }

  return [
    `Processed ${targets.length} article(s): created=${created} failed=${failed}.`,
    'Media uploads go to S3 when S3_BUCKET is configured.',
    '',
    ...lines,
  ].join('\n');
}

async function radarStatus(payload: Payload): Promise<string> {
  const { docs } = await payload.find({
    collection: 'article-topics',
    sort: '-createdAt',
    limit: 50,
    depth: 0,
    overrideAccess: true,
  });

  const radarTopics = (docs as ArticleTopic[]).filter(
    (topic) => (topic.source ?? 'manual') !== 'manual',
  );
  const onOff = (name: string) => (process.env[name] === 'false' ? 'off' : 'on');

  const lines = [
    `Search Console:   ${isSearchConsoleConfigured() ? 'configured' : 'NOT configured'}`,
    `Hacker News:      ${onOff('ARTICLE_RADAR_HN_ENABLED')}`,
    `Reddit:           ${onOff('ARTICLE_RADAR_REDDIT_ENABLED')}`,
    `GitHub:           ${onOff('ARTICLE_RADAR_GITHUB_ENABLED')}`,
    `Schedule:         ${
      process.env.ARTICLE_RADAR_ENABLED === 'true'
        ? `on (${getTopicRadarCron()})`
        : 'off'
    }`,
    `Auto-queue:       ${process.env.ARTICLE_RADAR_AUTO_QUEUE === 'true' ? 'on' : 'off'}`,
    `Min score:        ${process.env.ARTICLE_RADAR_MIN_SCORE ?? '75'}`,
    `Max topics/run:   ${process.env.ARTICLE_RADAR_MAX_TOPICS ?? '1'}`,
    `Model:            ${getRadarModel()}`,
  ];

  if (radarTopics.length === 0) {
    lines.push('', 'No radar topics yet.');
    return lines.join('\n');
  }

  lines.push('', 'Recent radar topics:');
  for (const topic of radarTopics.slice(0, 10)) {
    lines.push(
      `id=${topic.id} score=${topic.score ?? '-'} status=${topic.status} source=${
        topic.source
      } title=${topic.title}`,
    );
  }

  return lines.join('\n');
}

async function radarRun(payload: Payload): Promise<string> {
  const job = await payload.jobs.queue({
    task: 'topic-radar',
    input: {},
    queue: TOPIC_RADAR_QUEUE,
    overrideAccess: true,
  });

  return [
    `Queued topic radar job ${job.id}.`,
    'The radar queue is drained by autoRun within a minute; check radar:status.',
  ].join('\n');
}

async function telegramSetWebhook(): Promise<string> {
  let result: Awaited<ReturnType<typeof setTelegramWebhook>>;
  try {
    result = await setTelegramWebhook();
  } catch (error) {
    throw new AdminCliError(error instanceof Error ? error.message : String(error));
  }

  return [
    `Bot: @${result.botUsername || 'unknown'}`,
    `Webhook: ${result.webhookUrl}`,
    `Webhook info: url=${result.webhookInfoUrl || '(empty)'}${
      result.lastError ? `, last_error=${result.lastError}` : ''
    }`,
  ].join('\n');
}

export async function runAdminCommand(
  payload: Payload,
  command: string,
  args: string[],
): Promise<string> {
  switch (command) {
    case 'auth:status':
      return authStatus(payload);
    case 'auth:send-code':
      return authSendCode(payload);
    case 'auth:reset-limits':
      return authResetLimits(payload, args);
    case 'auth:clear-codes':
      return authClearCodes(payload);
    case 'admin:create':
      return adminCreate(payload, args);
    case 'articles:status':
      return articlesStatus(payload);
    case 'articles:generate':
      return articlesGenerate(payload, args);
    case 'articles:covers':
      return articlesCovers(payload, args);
    case 'radar:status':
      return radarStatus(payload);
    case 'radar:run':
      return radarRun(payload);
    case 'sessions:list':
      return sessionsList(payload);
    case 'sessions:revoke':
      return sessionsRevoke(payload, args);
    case 'rate-limit:reset': {
      const cleared = resetRateLimits();
      return `Cleared ${cleared} in-memory rate-limit bucket(s).`;
    }
    case 'telegram:set-webhook':
      return telegramSetWebhook();
    case 'migrate':
      await payload.db.migrate({ migrations: migrations as unknown as Migration[] });
      return 'Payload migrations applied.';
    case 'help':
      return ADMIN_CLI_HELP;
    default:
      throw new AdminCliError(`Unknown command: ${command}\n\n${ADMIN_CLI_HELP}`);
  }
}
