import type { TopicSignal } from './types';

interface RedditChild {
  data?: {
    created_utc?: number;
    id?: string;
    num_comments?: number;
    permalink?: string;
    score?: number;
    selftext?: string;
    subreddit?: string;
    title?: string;
  };
}

interface RedditResponse {
  data?: {
    children?: RedditChild[];
  };
}

const SUBREDDITS = ['programming', 'webdev', 'node', 'PostgreSQL', 'devops', 'ExperiencedDevs'];
const TECH = /(api|backend|frontend|web|node|javascript|typescript|react|next|postgres|sql|database|docker|kubernetes|linux|server|http|graphql|rest|auth|security|performance|cache|queue|job|rag|llm|vector|embedding|testing|deploy|architecture|microservice|monolith|rust|go\b|python|java|git|devops|compiler|runtime)/i;

async function fetchSubreddit(subreddit: string): Promise<TopicSignal[]> {
  const response = await fetch(
    `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/top.json?t=week&limit=25`,
    {
      headers: { 'User-Agent': 'letnull19a-topic-radar/1.0 (portfolio content research)' },
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (!response.ok) {
    throw new Error(`Reddit r/${subreddit} failed (${response.status})`);
  }

  const payload = (await response.json().catch(() => null)) as RedditResponse | null;
  const children = payload?.data?.children ?? [];

  return children
    .map((child): TopicSignal | null => {
      const data = child.data;
      const title = (data?.title ?? '').trim();
      const id = data?.id ?? '';
      const score = data?.score ?? 0;
      const comments = data?.num_comments ?? 0;

      if (!id || !title || title.length < 15 || title.length > 160) return null;
      if (score < 50) return null;
      if (!TECH.test(title)) return null;

      const selftext = (data?.selftext ?? '').trim().slice(0, 300);

      return {
        id: `reddit:${subreddit}:${id}`,
        source: 'reddit',
        title,
        summary: `${score} upvotes and ${comments} comments in r/${subreddit}.${
          selftext ? ` ${selftext}` : ''
        }`,
        metrics: `Reddit r/${subreddit}: ${score} upvotes, ${comments} comments`,
        sourceUrl: `https://www.reddit.com${data?.permalink ?? ''}`,
        publishedAt: data?.created_utc
          ? new Date(data.created_utc * 1000).toISOString()
          : undefined,
        rawScore: score + comments * 2,
      };
    })
    .filter((signal): signal is TopicSignal => signal !== null);
}

export async function fetchRedditSignals(): Promise<TopicSignal[]> {
  const results = await Promise.allSettled(SUBREDDITS.map((subreddit) => fetchSubreddit(subreddit)));
  const signals: TopicSignal[] = [];

  for (const result of results) {
    if (result.status === 'fulfilled') {
      signals.push(...result.value);
    } else {
      console.error('[radar] reddit source failed', result.reason);
    }
  }

  return signals.sort((a, b) => b.rawScore - a.rawScore).slice(0, 30);
}
