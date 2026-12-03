import { z } from 'zod';

const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_ARTICLE_MODEL = 'openai/gpt-4o-mini';
const DEFAULT_MAX_TOKENS = 3500;
const DEFAULT_ARTICLE_CRON = '0 9 * * *';
// The old shipped default was a Monday-only run. Treat it as the daily
// default so deployments that copied .env.example pick up the new cadence;
// any other value is respected verbatim.
const LEGACY_WEEKLY_CRON = '0 9 * * 1';

export class ArticleGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArticleGenerationError';
  }
}

export class DuplicateArticleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateArticleError';
  }
}

export interface ArticleGenerationInput {
  brief: string;
  category?: null | string;
  language?: null | string;
  title: string;
}

export interface GeneratedArticle {
  category: string;
  content: string;
  description: string;
  model: string;
  readTime: string;
  subtitle: string;
  title: string;
}

const generatedSchema = z.object({
  title: z.string().trim().min(6).max(140),
  description: z.string().trim().min(20).max(240),
  subtitle: z.string().trim().min(10).max(180),
  category: z.string().trim().min(2).max(80),
  content: z.string().trim().min(1200),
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

export function getArticleAutomationModel(): string {
  return env('ARTICLE_AUTOMATION_MODEL') || env('OPENROUTER_CHAT_MODEL') || DEFAULT_ARTICLE_MODEL;
}

export function getArticleAutomationCron(): string {
  const value = env('ARTICLE_AUTOMATION_CRON');

  if (!value) return DEFAULT_ARTICLE_CRON;

  if (value === LEGACY_WEEKLY_CRON) {
    console.warn(
      `[articles] ARTICLE_AUTOMATION_CRON is still the legacy weekly default (${value}); using daily ${DEFAULT_ARTICLE_CRON}. Set a different cron to override.`,
    );
    return DEFAULT_ARTICLE_CRON;
  }

  return value;
}

function maxTokens(): number {
  const raw = Number.parseInt(env('ARTICLE_AUTOMATION_MAX_TOKENS'), 10);
  if (!Number.isFinite(raw)) return DEFAULT_MAX_TOKENS;
  return Math.min(Math.max(raw, 1200), 8000);
}

function systemPrompt(language: string): string {
  const languageName = language === 'ru' ? 'Russian' : 'English';

  return [
    "You are a senior software engineer writing technical articles for Letnull19A's portfolio website.",
    `Write in ${languageName}.`,
    'Return exactly one JSON object and no surrounding text, markdown fences or comments.',
    'The JSON must have exactly these string fields:',
    '- "title": specific, 6-12 words, no clickbait.',
    '- "description": 1-2 sentences, at most 180 characters.',
    '- "subtitle": one sentence, at most 120 characters.',
    '- "category": short uppercase label, for example "BACKEND // ARCHITECTURE".',
    '- "content": 900-1400 words of GitHub-flavoured Markdown with a short lead paragraph, `##` sections, practical trade-offs and code blocks where useful.',
    'Illustrations:',
    '- Insert 1-2 Mermaid diagrams where they genuinely clarify a flow, architecture or comparison.',
    '- Use fenced ```mermaid blocks with valid Mermaid syntax (flowchart TD/LR or sequenceDiagram), short node labels and no HTML, styling directives, comments or external links.',
    '- Do not use images, Base64, HTML tags or ASCII art instead of diagrams; when a diagram adds nothing, omit it.',
    'Rules:',
    '- Do not invent employers, clients, personal anecdotes, metrics, dates, benchmarks or project results.',
    '- Do not claim the author has experience they may not have. Use a practical, technical voice.',
    '- If the brief lacks specifics, explain concepts, trade-offs and implementation patterns instead of inventing facts.',
    '- No emojis, no fluff, no generic "in today\'s fast-paced world" introductions.',
    '- Do not start the content with an H1 or repeat the title.',
    '- Do not open with generic phrases like "In modern application architectures" or "In today\'s fast-paced world"; start with a concrete problem, trade-off or scenario.',
    '- Do not repeat the title as the first heading; start with the lead paragraph.',
  ].join('\n');
}

function userPrompt(input: ArticleGenerationInput): string {
  return [
    `Topic: ${input.title}`,
    `Brief: ${input.brief}`,
    input.category ? `Preferred category: ${input.category}` : '',
    'Return the JSON object now.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function parseJsonContent(raw: string): unknown {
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
        // fall through to the shared error below
      }
    }
  }

  throw new ArticleGenerationError('Model response is not valid JSON');
}

function readTime(content: string): string {
  const words = content.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(3, Math.ceil(words / 200));
  return `${minutes} MIN READ`;
}

/** Models sometimes repeat the title as an H1 even when told not to. */
function stripLeadingH1(content: string): string {
  const lines = content.split('\n');
  const first = lines[0]?.trim() ?? '';

  if (first.startsWith('# ')) {
    lines.shift();
    while (lines[0]?.trim() === '') lines.shift();
  }

  return lines.join('\n').trim();
}

/**
 * Generate one article from an editor-provided topic and brief.
 *
 * The model is told not to invent personal experience, metrics or dates.
 * Output is validated and normalised before it reaches Payload.
 */
export async function generateArticleDraft(
  input: ArticleGenerationInput,
): Promise<GeneratedArticle> {
  const apiKey = env('OPENROUTER_API_KEY');
  if (!apiKey) {
    throw new ArticleGenerationError('OPENROUTER_API_KEY is not configured');
  }

  const model = getArticleAutomationModel();
  const baseUrl = (env('OPENROUTER_BASE_URL') || DEFAULT_OPENROUTER_BASE_URL).replace(/\/$/, '');
  const language = (input.language ?? 'en').trim().toLowerCase();
  const category = (input.category ?? 'ENGINEERING').trim() || 'ENGINEERING';

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': env('SITE_URL') || env('NEXT_PUBLIC_SITE_URL') || 'http://localhost:3000',
        'X-Title': 'Letnull19A Article Writer',
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: maxTokens(),
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt(language) },
          { role: 'user', content: userPrompt(input) },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (error) {
    throw new ArticleGenerationError(
      `OpenRouter request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new ArticleGenerationError(
      `OpenRouter returned ${response.status}: ${body.slice(0, 400) || response.statusText}`,
    );
  }

  const payload = (await response.json().catch(() => null)) as OpenRouterResponse | null;
  if (payload?.error?.message) {
    throw new ArticleGenerationError(`OpenRouter error: ${payload.error.message}`);
  }

  const raw = payload?.choices?.[0]?.message?.content;
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new ArticleGenerationError('OpenRouter returned an empty response');
  }

  const parsed = generatedSchema.safeParse(parseJsonContent(raw));
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'value'}: ${issue.message}`)
      .join('; ');
    throw new ArticleGenerationError(`Generated article failed validation: ${details}`);
  }

  const content = stripLeadingH1(parsed.data.content);

  return {
    title: parsed.data.title,
    description: parsed.data.description,
    subtitle: parsed.data.subtitle,
    category: parsed.data.category || category,
    content,
    model,
    readTime: readTime(content),
  };
}
