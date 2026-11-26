import type { TopicSignal } from './types';

interface HnHit {
  created_at?: string;
  num_comments?: number;
  objectID?: string;
  points?: number;
  title?: string;
  url?: string;
}

interface HnResponse {
  hits?: HnHit[];
}

const TECH = /(api|backend|frontend|web|node|javascript|typescript|react|next|postgres|sql|database|docker|kubernetes|linux|server|http|graphql|rest|auth|security|performance|cache|queue|job|rag|llm|vector|embedding|testing|deploy|architecture|microservice|monolith|rust|go\b|python|java|git|devops|compiler|runtime)/i;

export async function fetchHackerNewsSignals(): Promise<TopicSignal[]> {
  const response = await fetch(
    'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=50',
    {
      headers: { 'User-Agent': 'letnull19a-topic-radar/1.0' },
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (!response.ok) {
    throw new Error(`Hacker News failed (${response.status})`);
  }

  const payload = (await response.json().catch(() => null)) as HnResponse | null;
  const hits = payload?.hits ?? [];

  return hits
    .map((hit): TopicSignal | null => {
      const title = (hit.title ?? '').trim();
      const points = hit.points ?? 0;
      const comments = hit.num_comments ?? 0;
      const id = hit.objectID ?? '';

      if (!id || !title || title.length < 15 || title.length > 140) return null;
      if (points < 50) return null;
      if (!TECH.test(title)) return null;

      return {
        id: `hn:${id}`,
        source: 'hacker-news',
        title,
        summary: `${points} points and ${comments} comments on the Hacker News front page.${
          hit.url ? ` Linked page: ${hit.url}` : ''
        }`,
        metrics: `HN ${points} points, ${comments} comments`,
        sourceUrl: `https://news.ycombinator.com/item?id=${id}`,
        publishedAt: hit.created_at,
        rawScore: points + comments * 2,
      };
    })
    .filter((signal): signal is TopicSignal => signal !== null)
    .sort((a, b) => b.rawScore - a.rawScore)
    .slice(0, 30);
}
