import { postgresAdapter } from '@payloadcms/db-postgres';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { s3Storage } from '@payloadcms/storage-s3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildConfig } from 'payload';
import sharp from 'sharp';

import { Articles } from '@/collections/Articles';
import { ArticleTopics } from '@/collections/ArticleTopics';
import { Cases } from '@/collections/Cases';
import { Documents } from '@/collections/Documents';
import { LoginCodes } from '@/collections/LoginCodes';
import { Media } from '@/collections/Media';
import { TelegramSessions } from '@/collections/TelegramSessions';
import { Users } from '@/collections/Users';
import { ragIngestTask } from '@/jobs/rag-ingest';
import { ARTICLE_QUEUE, articleGenerateTask } from '@/jobs/article-generate';
import { COVERS_QUEUE, articleCoversTask, getArticleCoversCron } from '@/jobs/article-covers';
import { TOPIC_RADAR_QUEUE, getTopicRadarCron, topicRadarTask } from '@/jobs/topic-radar';
import { getArticleAutomationCron } from '@/lib/articles/generate';
import { migrations } from '@/migrations';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

const serverURL = (
  process.env.SITE_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'http://localhost:3000'
).replace(/\/$/, '');

// Emergency DNS fallback for the managed Postgres host. The authoritative
// web2bizz.store nameservers fail intermittently, so getaddrinfo() returns
// EAI_AGAIN and every content query fails. The IP is stable; set
// DATABASE_FALLBACK_HOST to override it, or remove this block once DNS is fixed.
const LEGACY_DB_HOST = 'pg.db.web2bizz.store';
const DATABASE_FALLBACK_HOST = (process.env.DATABASE_FALLBACK_HOST || '207.180.223.153').trim();

const databaseConnectionString = (() => {
  const raw = process.env.DATABASE_URL || '';
  if (!raw || !DATABASE_FALLBACK_HOST) return raw;

  try {
    const url = new URL(raw);
    if (url.hostname === LEGACY_DB_HOST) {
      url.hostname = DATABASE_FALLBACK_HOST;
      return url.toString();
    }
  } catch {
    // Keep the original connection string; the adapter will report the error.
  }

  return raw;
})();

const databaseHost = (() => {
  try {
    return new URL(databaseConnectionString).hostname;
  } catch {
    return 'invalid';
  }
})();

const s3Enabled = Boolean(process.env.S3_BUCKET);

const s3Acl =
  process.env.S3_ACL === 'private'
    ? 'private'
    : process.env.S3_ACL === 'public-read'
      ? 'public-read'
      : undefined;

const s3SignedDownloads = process.env.S3_SIGNED_DOWNLOADS === 'true' || s3Acl === 'private';

const articleAutomationEnabled = process.env.ARTICLE_AUTOMATION_ENABLED === 'true';
const articleRadarEnabled = process.env.ARTICLE_RADAR_ENABLED === 'true';
// Cover backfill is opt-out: the site should never keep a blank cover just
// because the env was not configured explicitly.
const articleCoversEnabled = process.env.ARTICLE_COVERS_ENABLED !== 'false';

// Effective schedules and S3 presence are logged once so production cadence
// and storage can be diagnosed from container logs without exposing secrets.
const s3EnvFlags = ['S3_BUCKET', 'S3_ENDPOINT', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']
  .map((key) => `${key}=${process.env[key] ? 'set' : 'unset'}`)
  .join(' ');

console.log(
  `[content] writer=${articleAutomationEnabled ? 'on' : 'off'} cron=${getArticleAutomationCron()} ` +
    `radar=${articleRadarEnabled ? 'on' : 'off'} cron=${getTopicRadarCron()} ` +
    `covers=${articleCoversEnabled ? 'on' : 'off'} cron=${getArticleCoversCron()} ` +
    `s3=${s3Enabled ? 'on' : 'off'} ${s3EnvFlags} dbHost=${databaseHost}`,
);

export default buildConfig({
  serverURL,
  admin: {
    user: Users.slug,
    theme: 'dark',
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      beforeLogin: ['/components/admin/telegram-login#TelegramLogin'],
    },
    meta: {
      titleSuffix: ' — Letnull19A CMS',
    },
  },
  onInit: async (payload) => {
    if (!articleCoversEnabled) return;

    // Heal covers right after a deploy. Local uploads are wiped with the
    // container, so waiting for the next 10-minute tick would leave broken
    // images on the site for a while.
    try {
      await payload.jobs.queue({
        task: 'article-covers',
        input: {},
        queue: COVERS_QUEUE,
        overrideAccess: true,
      });
    } catch (error) {
      console.error('[covers] failed to queue startup backfill', error);
    }
  },
  collections: [
    Users,
    Articles,
    ArticleTopics,
    Cases,
    Media,
    Documents,
    LoginCodes,
    TelegramSessions,
  ],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: databaseConnectionString,
      ...(process.env.DATABASE_SSL === 'true'
        ? { ssl: { rejectUnauthorized: false } }
        : {}),
    },
    // Migrations are the only schema source of truth, in development too.
    // Run `pnpm --filter frontend migrate` after pulling schema changes.
    push: false,
    migrationDir: path.resolve(dirname, 'migrations'),
    prodMigrations: migrations,
  }),
  sharp,
  plugins: [
    s3Storage({
      enabled: s3Enabled,
      // Keep the schema identical in local (no S3) and production (S3) runs.
      alwaysInsertFields: true,
      bucket: process.env.S3_BUCKET || '',
      acl: s3Acl,
      config: {
        endpoint: process.env.S3_ENDPOINT || undefined,
        region: process.env.S3_REGION || 'auto',
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
        // Omit credentials to use the AWS default provider chain (IAM roles).
        ...(process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
          ? {
              credentials: {
                accessKeyId: process.env.S3_ACCESS_KEY_ID,
                secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
              },
            }
          : {}),
      },
      collections: {
        media: {
          prefix: process.env.S3_MEDIA_PREFIX || 'media',
          ...(s3SignedDownloads ? { signedDownloads: true } : {}),
        },
        documents: {
          prefix: process.env.S3_DOCUMENTS_PREFIX || 'documents',
          ...(s3SignedDownloads ? { signedDownloads: true } : {}),
        },
      },
    }),
  ],
  jobs: {
    tasks: [
      ragIngestTask,
      {
        ...articleGenerateTask,
        schedule: articleAutomationEnabled
          ? [{ cron: getArticleAutomationCron(), queue: ARTICLE_QUEUE }]
          : [],
      },
      {
        ...topicRadarTask,
        schedule: articleRadarEnabled
          ? [{ cron: getTopicRadarCron(), queue: TOPIC_RADAR_QUEUE }]
          : [],
      },
      {
        ...articleCoversTask,
        schedule: articleCoversEnabled
          ? [{ cron: getArticleCoversCron(), queue: COVERS_QUEUE }]
          : [],
      },
    ],
    deleteJobOnComplete: true,
    // The article, radar and cover queues are always drained so manual appctl
    // runs work even when the scheduled automation is disabled.
    autoRun: [
      {
        cron: '* * * * *',
        queue: 'rag',
      },
      {
        cron: '* * * * *',
        queue: ARTICLE_QUEUE,
      },
      {
        cron: '* * * * *',
        queue: TOPIC_RADAR_QUEUE,
      },
      {
        cron: '* * * * *',
        queue: COVERS_QUEUE,
      },
    ],
  },
});
