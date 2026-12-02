import type { TaskConfig } from 'payload';

import { backfillArticleCovers } from '@/lib/articles/cover';

export const COVERS_QUEUE = 'covers';

const DEFAULT_CRON = '*/10 * * * *';
const DEFAULT_MAX_PER_RUN = 3;

export interface ArticleCoversInput {
  limit?: number;
}

export interface ArticleCoversOutput {
  created: number;
  failed: number;
  processed: number;
  skipped: number;
  status: 'done' | 'partial';
}

export function getArticleCoversCron(): string {
  return (process.env.ARTICLE_COVERS_CRON ?? '').trim() || DEFAULT_CRON;
}

function maxPerRun(input: ArticleCoversInput): number {
  const raw = input.limit ?? Number.parseInt(process.env.ARTICLE_COVERS_MAX ?? '', 10);
  if (!Number.isFinite(raw)) return DEFAULT_MAX_PER_RUN;
  return Math.min(Math.max(raw, 1), 20);
}

/**
 * Safety net for articles created outside the AI writer (or created before
 * covers existed): generates a branded cover for anything still missing one.
 *
 * The job is idempotent and runs on a schedule, so a failed S3 upload is
 * retried on the next tick without blocking the rest of the site.
 */
export const articleCoversTask: TaskConfig<{
  input: ArticleCoversInput;
  output: ArticleCoversOutput;
}> = {
  slug: 'article-covers',
  label: 'Articles: backfill missing covers',
  retries: 1,
  handler: async ({ input, req }) => {
    const result = await backfillArticleCovers(req.payload, { limit: maxPerRun(input ?? {}) });

    console.log(
      `[covers] processed=${result.processed} created=${result.created} skipped=${result.skipped} failed=${result.failed}`,
    );

    for (const item of result.items) {
      if (item.status === 'failed') {
        console.error(`[covers] id=${item.id} slug=${item.slug} failed: ${item.error ?? 'unknown error'}`);
      }
    }

    return {
      output: {
        status: result.failed > 0 ? 'partial' : 'done',
        processed: result.processed,
        created: result.created,
        skipped: result.skipped,
        failed: result.failed,
      },
    };
  },
};
