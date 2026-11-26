import type { TopicSignal } from './types';

interface GithubRepo {
  created_at?: string;
  description?: string;
  full_name?: string;
  html_url?: string;
  language?: string;
  stargazers_count?: number;
  topics?: string[];
}

interface GithubResponse {
  items?: GithubRepo[];
  message?: string;
}

const TECH = /(api|backend|frontend|web|node|javascript|typescript|react|next|postgres|sql|database|docker|kubernetes|linux|server|http|graphql|rest|auth|security|performance|cache|queue|job|rag|llm|vector|embedding|testing|deploy|architecture|microservice|monolith|rust|go\b|python|java|git|devops|compiler|runtime|cli|orm|framework)/i;

export async function fetchGithubSignals(): Promise<TopicSignal[]> {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const params = new URLSearchParams({
    q: `created:>${since} stars:>100`,
    sort: 'stars',
    order: 'desc',
    per_page: '30',
  });

  const token = (process.env.GITHUB_TOKEN ?? '').trim();
  const response = await fetch(`https://api.github.com/search/repositories?${params}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'letnull19a-topic-radar/1.0',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`GitHub search failed (${response.status}): ${body.slice(0, 200)}`);
  }

  const payload = (await response.json().catch(() => null)) as GithubResponse | null;
  if (payload?.message) {
    throw new Error(`GitHub search error: ${payload.message}`);
  }

  return (payload?.items ?? [])
    .map((repo): TopicSignal | null => {
      const name = (repo.full_name ?? '').trim();
      const description = (repo.description ?? '').trim();
      const stars = repo.stargazers_count ?? 0;
      const topics = (repo.topics ?? []).join(' ');

      if (!name || !description || description.length < 15) return null;
      if (stars < 100) return null;
      if (!TECH.test(`${name} ${description} ${topics}`)) return null;

      return {
        id: `github:${name}`,
        source: 'github',
        title: `${name}: ${description}`.slice(0, 160),
        summary: `${stars} stars, ${repo.language ?? 'unknown language'}. ${description}`,
        metrics: `GitHub ${stars} stars`,
        sourceUrl: repo.html_url,
        publishedAt: repo.created_at,
        rawScore: stars / 10,
      };
    })
    .filter((signal): signal is TopicSignal => signal !== null)
    .slice(0, 20);
}
