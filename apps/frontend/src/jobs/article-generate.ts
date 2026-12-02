import type { Payload, TaskConfig } from 'payload';

import type { ArticleTopic } from '@/payload-types';

import {
  DuplicateArticleError,
  generateArticleDraft,
  getArticleAutomationModel,
} from '@/lib/articles/generate';
import { createArticleCover } from '@/lib/articles/cover';
import { slugify } from '@/lib/payload/slug';

export const ARTICLE_QUEUE = 'articles';

const STALE_PROCESSING_MS = 30 * 60 * 1000;

export interface ArticleGenerateInput {
  topicId?: string;
}

export interface ArticleGenerateOutput {
  articleId?: number | string;
  error?: string;
  slug?: string;
  status: 'done' | 'failed' | 'idle' | 'skipped';
}

async function resetStaleTopics(payload: Payload): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_PROCESSING_MS).toISOString();
  const { docs } = await payload.find({
    collection: 'article-topics',
    where: {
      and: [{ status: { equals: 'processing' } }, { updatedAt: { less_than: cutoff } }],
    },
    limit: 20,
    depth: 0,
    overrideAccess: true,
  });

  for (const topic of docs) {
    await payload.update({
      collection: 'article-topics',
      id: topic.id,
      data: {
        status: 'queued',
        lastError: 'Reset stale processing state after 30 minutes.',
      },
      overrideAccess: true,
    });
  }
}

async function findTopic(
  payload: Payload,
  input: ArticleGenerateInput,
): Promise<ArticleTopic | null> {
  if (input.topicId) {
    const topic = (await payload
      .findByID({
        collection: 'article-topics',
        id: input.topicId,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)) as ArticleTopic | null;

    return topic;
  }

  const { docs } = await payload.find({
    collection: 'article-topics',
    where: {
      and: [
        { status: { equals: 'queued' } },
        { runAt: { less_than_equal: new Date().toISOString() } },
      ],
    },
    sort: 'runAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });

  return (docs[0] as ArticleTopic | undefined) ?? null;
}

async function uniqueSlug(payload: Payload, title: string): Promise<string> {
  const base = slugify(title);
  let slug = base;

  for (let attempt = 2; attempt <= 20; attempt += 1) {
    const existing = await payload.find({
      collection: 'articles',
      where: { slug: { equals: slug } },
      limit: 1,
      depth: 0,
      draft: true,
      overrideAccess: true,
      select: { slug: true },
    });

    if (existing.totalDocs === 0) return slug;
    slug = `${base}-${attempt}`;
  }

  return `${base}-${Date.now().toString(36)}`;
}

async function assertUniqueTitle(payload: Payload, title: string): Promise<void> {
  const key = title.trim().toLowerCase();
  const { docs } = await payload.find({
    collection: 'articles',
    limit: 200,
    sort: '-createdAt',
    depth: 0,
    draft: true,
    overrideAccess: true,
    select: { title: true },
  });

  if (docs.some((doc) => String(doc.title ?? '').trim().toLowerCase() === key)) {
    throw new DuplicateArticleError(`An article with the title "${title}" already exists.`);
  }
}

/**
 * Scheduled AI writer.
 *
 * One queue item per run keeps auto-published output reviewable in volume.
 * Duplicate titles are skipped instead of creating near-duplicate pages.
 */
export const articleGenerateTask: TaskConfig<{
  input: ArticleGenerateInput;
  output: ArticleGenerateOutput;
}> = {
  slug: 'article-generate',
  label: 'Articles: generate from topic queue',
  retries: 0,
  handler: async ({ input, req }) => {
    const { payload } = req;

    await resetStaleTopics(payload);

    const topic = await findTopic(payload, input);
    if (!topic) {
      return { output: { status: 'idle' } };
    }

    if (topic.status === 'processing') {
      return {
        output: {
          status: 'skipped',
          error: `Topic ${topic.id} is already processing.`,
        },
      };
    }

    if (topic.status === 'done' && topic.article) {
      return {
        output: {
          status: 'skipped',
          error: `Topic ${topic.id} already produced an article.`,
        },
      };
    }

    const attempts = (topic.attempts ?? 0) + 1;

    await payload.update({
      collection: 'article-topics',
      id: topic.id,
      data: {
        status: 'processing',
        attempts,
        lastError: null,
        model: getArticleAutomationModel(),
      },
      overrideAccess: true,
    });

    try {
      const generated = await generateArticleDraft({
        title: topic.title,
        brief: topic.brief,
        category: topic.category,
        language: topic.language,
      });

      await assertUniqueTitle(payload, generated.title);
      const slug = await uniqueSlug(payload, generated.title);

      const articleDate = new Date().toISOString();
      let coverImage: number | null = null;

      try {
        coverImage = await createArticleCover(payload, {
          title: generated.title,
          slug,
          category: generated.category,
          date: articleDate,
          readTime: generated.readTime,
        });
      } catch (coverError) {
        // A missing cover must not lose the generated article: log and keep going.
        console.error(
          `[articles] cover generation failed for "${generated.title}"`,
          coverError instanceof Error ? coverError.message : coverError,
        );
      }

      const article = await payload.create({
        collection: 'articles',
        data: {
          title: generated.title,
          slug,
          description: generated.description,
          subtitle: generated.subtitle,
          date: articleDate,
          readTime: generated.readTime,
          category: generated.category,
          content: generated.content,
          ...(coverImage ? { coverImage } : {}),
          _status: topic.publish ? 'published' : 'draft',
        },
        overrideAccess: true,
      });

      await payload.update({
        collection: 'article-topics',
        id: topic.id,
        data: {
          status: 'done',
          article: article.id,
          generatedAt: new Date().toISOString(),
          model: generated.model,
          lastError: null,
        },
        overrideAccess: true,
      });

      return {
        output: {
          status: 'done',
          articleId: article.id,
          slug,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const status = error instanceof DuplicateArticleError ? 'skipped' : 'failed';

      try {
        await payload.update({
          collection: 'article-topics',
          id: topic.id,
          data: {
            status,
            lastError: message.slice(0, 4000),
          },
          overrideAccess: true,
        });
      } catch (updateError) {
        console.error(`[articles] failed to update topic ${topic.id}`, updateError);
      }

      console.error(`[articles] generation ${status} for topic ${topic.id}: ${message}`);

      return {
        output: {
          status,
          error: message,
        },
      };
    }
  },
};
