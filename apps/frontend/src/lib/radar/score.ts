import { z } from 'zod';

import type { RadarTopic, TopicSignal } from './types';

const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_RADAR_MODEL = 'openai/gpt-4o-mini';
const MAX_SIGNALS = 60;
const MAX_EXISTING = 80;

export class RadarError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RadarError';
  }
}

export interface ExistingContentItem {
  category?: null | string;
  title: string;
}

const radarSchema = z.object({
  topics: z
    .array(
      z.object({
        signalId: z.string().trim().min(1),
        title: z.string().trim().min(6).max(140),
        brief: z.string().trim().min(40).max(2000),
        category: z.string().trim().min(2).max(80),
        score: z.coerce.number().min(0).max(100),
        rationale: z.string().trim().min(20).max(1000),
      }),
    )
    .max(5),
});

interface OpenRouterResponse {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
  error?: {
    message?: string;
  };
}

function env(name: string): string {
  return (process.env[name] ?? '').trim();
}

export function getRadarModel(): string {
  return (
    env('ARTICLE_RADAR_MODEL') ||
    env('ARTICLE_AUTOMATION_MODEL') ||
    env('OPENROUTER_CHAT_MODEL') ||
    DEFAULT_RADAR_MODEL
  );
}

function systemPrompt(): string {
  return [
    "You are the content strategist for Letnull19A's portfolio website.",
    'Audience: senior engineers, tech leads and hiring managers evaluating practical engineering depth.',
    'Pick at most 3 article topics that are:',
    '- technical, specific and useful;',
    '- relevant to backend, architecture, frontend, infrastructure, databases, AI/RAG or developer experience;',
    '- evergreen or timely but not breaking news;',
    '- supportable in 900-1400 words without inventing personal experience, metrics, dates or project results.',
    'Reject politics, drama, YMYL, market news, product announcements, listicles, too-broad topics ("what is programming") and duplicates of the existing content.',
    'Use ONLY the provided signals. Do not invent trends, sources or facts.',
    'The brief must describe structure, trade-offs and questions to answer, not invented facts.',
    'Return exactly one JSON object, no markdown fences:',
    '{"topics":[{"signalId":"<id from the input>","title":"...","brief":"...","category":"...","score":0-100,"rationale":"..."}]}',
    'Score 0-100 by relevance, demand, novelty and risk. Only include topics you would publish on this site.',
  ].join('\n');
}

function parseJson(raw: string): unknown {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(unfenced.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
  }

  throw new RadarError('Radar model response is not valid JSON');
}

/**
 * Ask the model to turn raw signals into scored, publishable article topics.
 *
 * The model can only refer to provided signal ids; unknown ids are dropped, so
 * it cannot invent a source or a trend.
 */
export async function scoreTopicSignals(
  signals: TopicSignal[],
  existingContent: ExistingContentItem[],
): Promise<RadarTopic[]> {
  if (signals.length === 0) return [];

  const apiKey = env('OPENROUTER_API_KEY');
  if (!apiKey) {
    throw new RadarError('OPENROUTER_API_KEY is not configured');
  }

  const model = getRadarModel();
  const baseUrl = (env('OPENROUTER_BASE_URL') || DEFAULT_OPENROUTER_BASE_URL).replace(/\/$/, '');
  const signalById = new Map(signals.map((signal) => [signal.id, signal]));

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': env('SITE_URL') || env('NEXT_PUBLIC_SITE_URL') || 'http://localhost:3000',
      'X-Title': 'Letnull19A Topic Radar',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 2500,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt() },
        {
          role: 'user',
          content: JSON.stringify({
            existingContent: existingContent.slice(0, MAX_EXISTING),
            signals: signals.slice(0, MAX_SIGNALS).map((signal) => ({
              id: signal.id,
              source: signal.source,
              title: signal.title,
              summary: signal.summary,
              metrics: signal.metrics,
            })),
          }),
        },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new RadarError(
      `OpenRouter radar failed (${response.status}): ${body.slice(0, 400) || response.statusText}`,
    );
  }

  const payload = (await response.json().catch(() => null)) as OpenRouterResponse | null;
  if (payload?.error?.message) {
    throw new RadarError(`OpenRouter radar error: ${payload.error.message}`);
  }

  const raw = payload?.choices?.[0]?.message?.content;
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new RadarError('OpenRouter radar returned an empty response');
  }

  const parsed = radarSchema.safeParse(parseJson(raw));
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'value'}: ${issue.message}`)
      .join('; ');
    throw new RadarError(`Radar response failed validation: ${details}`);
  }

  return parsed.data.topics
    .flatMap((topic) => {
      const signal = signalById.get(topic.signalId);
      if (!signal) return [];

      return [
        {
          title: topic.title.replace(/^#+\s*/, '').trim(),
          brief: topic.brief,
          category: topic.category,
          score: Math.round(topic.score),
          rationale: topic.rationale,
          signalId: signal.id,
          source: signal.source,
          sourceUrl: signal.sourceUrl,
          signal: `${signal.metrics}. ${signal.summary}`,
        } satisfies RadarTopic,
      ];
    })
    .sort((a, b) => b.score - a.score);
}
