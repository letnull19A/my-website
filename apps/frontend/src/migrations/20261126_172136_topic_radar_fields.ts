import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_article_topics_source" AS ENUM('manual', 'search-console', 'hacker-news', 'reddit', 'github', 'rss');
  ALTER TYPE "public"."enum_article_topics_status" ADD VALUE 'proposed' BEFORE 'queued';
  ALTER TYPE "public"."enum_article_topics_status" ADD VALUE 'rejected';
  ALTER TYPE "public"."enum_payload_jobs_log_task_slug" ADD VALUE 'topic-radar';
  ALTER TYPE "public"."enum_payload_jobs_task_slug" ADD VALUE 'topic-radar';
  ALTER TABLE "article_topics" ADD COLUMN "signal" varchar;
  ALTER TABLE "article_topics" ADD COLUMN "rationale" varchar;
  ALTER TABLE "article_topics" ADD COLUMN "source" "enum_article_topics_source" DEFAULT 'manual';
  ALTER TABLE "article_topics" ADD COLUMN "source_url" varchar;
  ALTER TABLE "article_topics" ADD COLUMN "score" numeric;
  ALTER TABLE "article_topics" ADD COLUMN "discovered_at" timestamp(3) with time zone;
  CREATE INDEX "article_topics_source_idx" ON "article_topics" USING btree ("source");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "article_topics" ALTER COLUMN "status" SET DATA TYPE text;
  ALTER TABLE "article_topics" ALTER COLUMN "status" SET DEFAULT 'queued'::text;
  DROP TYPE "public"."enum_article_topics_status";
  CREATE TYPE "public"."enum_article_topics_status" AS ENUM('queued', 'processing', 'done', 'failed', 'skipped');
  ALTER TABLE "article_topics" ALTER COLUMN "status" SET DEFAULT 'queued'::"public"."enum_article_topics_status";
  ALTER TABLE "article_topics" ALTER COLUMN "status" SET DATA TYPE "public"."enum_article_topics_status" USING "status"::"public"."enum_article_topics_status";
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'rag-ingest', 'article-generate');
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_log_task_slug" USING "task_slug"::"public"."enum_payload_jobs_log_task_slug";
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'rag-ingest', 'article-generate');
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_task_slug" USING "task_slug"::"public"."enum_payload_jobs_task_slug";
  DROP INDEX "article_topics_source_idx";
  ALTER TABLE "article_topics" DROP COLUMN "signal";
  ALTER TABLE "article_topics" DROP COLUMN "rationale";
  ALTER TABLE "article_topics" DROP COLUMN "source";
  ALTER TABLE "article_topics" DROP COLUMN "source_url";
  ALTER TABLE "article_topics" DROP COLUMN "score";
  ALTER TABLE "article_topics" DROP COLUMN "discovered_at";
  DROP TYPE "public"."enum_article_topics_source";`)
}
