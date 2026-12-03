import type { Payload, TaskConfig } from 'payload';

import type { Article, ArticleTopic } from '@/payload-types';

import { collectTopicSignals } from '@/lib/radar/collect';
import { isDuplicateTitle } from '@/lib/radar/dedupe';
import { scoreTopicSignals } from '@/lib/radar/score';
import type { RadarOutput, RadarTopic, RadarTopicCreated } from '@/lib/radar/types';

export const TOPIC_RADAR_QUEUE = 'radar';

export interface TopicRadarInput {
  // Reserved for future manual targeting.
  force?: boolean;
}

export type TopicRadarOutput = RadarOutput;

const DEFAULT_RADAR_CRON = '0 8 * * *';
// Sunday-only default from the first release; upgraded to a daily scan so the
// daily writer always has a fresh topic.
const LEGACY_WEEKLY_RADAR_CRON = '0 9 * * 0';

export function getTopicRadarCron(): string {
  const value = (process.env.ARTICLE_RADAR_CRON ?? '').trim();

  if (!value) return DEFAULT_RADAR_CRON;

  if (value === LEGACY_WEEKLY_RADAR_CRON) {
    console.warn(
      `[radar] ARTICLE_RADAR_CRON is still the legacy weekly default (${value}); using daily ${DEFAULT_RADAR_CRON}. Set a different cron to override.`,
    );
    return DEFAULT_RADAR_CRON;
  }

  return value;
}

function intEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = Number.parseInt(process.env[name] ?? '', 10);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(Math.max(raw, min), max);
}

async function loadExisting(payload: Payload): Promise<{
  content: Array<{ category?: null | string; title: string }>;
  sourceUrls: Set<string>;
  titles: string[];
}> {
  const [articles, topics] = await Promise.all([
    payload.find({
      collection: 'articles',
      limit: 200,
      sort: '-createdAt',
      depth: 0,
      draft: true,
      overrideAccess: true,
      select: { title: true, category: true },
    }),
    payload.find({
      collection: 'article-topics',
      limit: 200,
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
      select: { title: true, category: true, sourceUrl: true, status: true },
    }),
  ]);

  const activeTopics = (topics.docs as ArticleTopic[]).filter(
    (topic) => topic.status !== 'rejected',
  );

  return {
    content: [
      ...(articles.docs as Article[]).map((article) => ({
        title: article.title,
        category: article.category,
      })),
      ...activeTopics.map((topic) => ({
        title: topic.title,
        category: topic.category,
      })),
    ],
    sourceUrls: new Set(
      activeTopics
        .map((topic) => (topic.sourceUrl ?? '').trim())
        .filter((url): url is string => Boolean(url)),
    ),
    titles: [
      ...(articles.docs as Article[]).map((article) => article.title),
      ...activeTopics.map((topic) => topic.title),
    ],
  };
}

function createTopic(
  payload: Payload,
  topic: RadarTopic,
  status: 'proposed' | 'queued',
  publish: boolean,
): Promise<ArticleTopic> {
  return payload.create({
    collection: 'article-topics',
    data: {
      title: topic.title,
      brief: topic.brief,
      category: topic.category,
      language: 'en',
      publish,
      status,
      runAt: new Date().toISOString(),
      source: topic.source,
      sourceUrl: topic.sourceUrl ?? null,
      score: topic.score,
      rationale: topic.rationale,
      signal: topic.signal,
      discoveredAt: new Date().toISOString(),
    },
    overrideAccess: true,
  }) as Promise<ArticleTopic>;
}

/**
 * Scheduled topic radar (daily by default).
 *
 * Sources provide real-world demand/trend signals; the model only filters and
 * angles them. It cannot invent a source because every topic must reference a
 * known signal id. Fully automatic mode queues the accepted topics, which the
 * article writer picks up on its next run.
 */
export const topicRadarTask: TaskConfig<{
  input: TopicRadarInput;
  output: TopicRadarOutput;
}> = {
  slug: 'topic-radar',
  label: 'Articles: discover topics',
  retries: 0,
  handler: async ({ req }) => {
    const { payload } = req;
    const { signals, errors } = await collectTopicSignals();
    const existing = await loadExisting(payload);

    if (signals.length === 0) {
      return {
        output: {
          discovered: 0,
          queued: 0,
          proposed: 0,
          skipped: 0,
          topics: [],
          error: errors.length > 0 ? errors.join('; ') : 'No signals from configured sources',
        },
      };
    }

    let scored: RadarTopic[];
    try {
      scored = await scoreTopicSignals(signals, existing.content);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[radar] scoring failed', message);
      return {
        output: {
          discovered: signals.length,
          queued: 0,
          proposed: 0,
          skipped: 0,
          topics: [],
          error: message,
        },
      };
    }

    const minScore = intEnv('ARTICLE_RADAR_MIN_SCORE', 75, 0, 100);
    const maxTopics = intEnv('ARTICLE_RADAR_MAX_TOPICS', 1, 1, 5);
    const autoQueue = process.env.ARTICLE_RADAR_AUTO_QUEUE === 'true';

    const accepted = scored
      .filter((topic) => topic.score >= minScore)
      .filter((topic) => !topic.sourceUrl || !existing.sourceUrls.has(topic.sourceUrl))
      .filter((topic) => !isDuplicateTitle(topic.title, existing.titles))
      .slice(0, maxTopics);

    const created: RadarTopicCreated[] = [];

    for (const topic of accepted) {
      try {
        const doc = await createTopic(
          payload,
          topic,
          autoQueue ? 'queued' : 'proposed',
          autoQueue,
        );
        created.push({
          id: doc.id,
          title: doc.title,
          score: doc.score ?? topic.score,
          status: doc.status,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[radar] failed to create topic "${topic.title}": ${message}`);
        errors.push(message);
      }
    }

    console.log(
      `[radar] signals=${signals.length} scored=${scored.length} accepted=${created.length} autoQueue=${autoQueue}`,
    );

    return {
      output: {
        discovered: signals.length,
        queued: created.filter((topic) => topic.status === 'queued').length,
        proposed: created.filter((topic) => topic.status === 'proposed').length,
        skipped: scored.length - created.length,
        topics: created,
        ...(errors.length > 0 ? { error: errors.join('; ') } : {}),
      },
    };
  },
};
