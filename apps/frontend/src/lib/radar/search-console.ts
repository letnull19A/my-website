import { createSign } from 'node:crypto';

import type { TopicSignal } from './types';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const API_URL = 'https://searchconsole.googleapis.com/webmasters/v3/sites';

interface TokenCache {
  expiresAt: number;
  token: string;
}

interface GscRow {
  clicks: number;
  ctr: number;
  impressions: number;
  keys: string[];
  position: number;
}

interface GscResponse {
  rows?: GscRow[];
}

let tokenCache: TokenCache | null = null;

function env(name: string): string {
  return (process.env[name] ?? '').trim();
}

function privateKey(): string {
  return env('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY').replace(/\\n/g, '\n');
}

export function isSearchConsoleConfigured(): boolean {
  return Boolean(
    env('GSC_SITE_URL') &&
      env('GOOGLE_SERVICE_ACCOUNT_EMAIL') &&
      env('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY'),
  );
}

function base64url(value: string): string {
  return Buffer.from(value).toString('base64url');
}

function signJwt(): string {
  const email = env('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const key = privateKey();
  const now = Math.floor(Date.now() / 1000);

  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(
    JSON.stringify({
      iss: email,
      scope: SCOPE,
      aud: TOKEN_URL,
      exp: now + 3600,
      iat: now,
    }),
  );

  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(key, 'base64url');

  return `${header}.${claim}.${signature}`;
}

async function getAccessToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) {
    return tokenCache.token;
  }

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: signJwt(),
    }),
    signal: AbortSignal.timeout(20_000),
  });

  const payload = (await response.json().catch(() => null)) as
    | { access_token?: string; error_description?: string; expires_in?: number }
    | null;

  if (!response.ok || !payload?.access_token) {
    throw new Error(
      `Search Console auth failed (${response.status}): ${
        payload?.error_description || response.statusText
      }`,
    );
  }

  tokenCache = {
    token: payload.access_token,
    expiresAt: Date.now() + Math.max(300, payload.expires_in ?? 3600) * 1000,
  };

  return tokenCache.token;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isBranded(query: string): boolean {
  return /(letnull|aleksei|volkov|portfolio|resume|cv\b|hire me|contact)/i.test(query);
}

function isTechnical(query: string): boolean {
  return /(api|backend|frontend|web|node|javascript|typescript|react|next|postgres|sql|database|docker|kubernetes|linux|server|http|graphql|rest|auth|security|performance|cache|queue|job|rag|llm|vector|embedding|testing|deploy|architecture|microservice|monolith|rust|go\b|python|java|git|devops|ci\/cd)/i.test(
    query,
  );
}

/**
 * Search Console is the strongest demand signal: real queries where the site
 * already has impressions but weak CTR/position.
 */
export async function fetchSearchConsoleSignals(): Promise<TopicSignal[]> {
  if (!isSearchConsoleConfigured()) {
    return [];
  }

  const siteUrl = env('GSC_SITE_URL');
  const token = await getAccessToken();

  const end = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const start = new Date(end.getTime() - 27 * 24 * 60 * 60 * 1000);

  const response = await fetch(`${API_URL}/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      startDate: isoDate(start),
      endDate: isoDate(end),
      dimensions: ['query'],
      rowLimit: 200,
      type: 'web',
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `Search Console query failed (${response.status}): ${body.slice(0, 300) || response.statusText}`,
    );
  }

  const payload = (await response.json().catch(() => null)) as GscResponse | null;
  const rows = payload?.rows ?? [];

  return rows
    .map((row, index): TopicSignal | null => {
      const query = row.keys[0]?.trim() ?? '';
      const words = query.split(/\s+/).filter(Boolean);
      const ctr = row.ctr ?? 0;
      const position = row.position ?? 0;
      const impressions = row.impressions ?? 0;
      const clicks = row.clicks ?? 0;

      if (!query || words.length < 2 || words.length > 12) return null;
      if (query.length > 120) return null;
      if (impressions < 20) return null;
      if (isBranded(query)) return null;
      if (!isTechnical(query)) return null;

      const opportunity =
        impressions * Math.max(0, 1 - ctr) * (position > 10 ? 1.3 : position > 5 ? 1.1 : 0.8);

      return {
        id: `gsc:${index}`,
        source: 'search-console',
        title: query,
        summary: `Search query with ${impressions} impressions and ${clicks} clicks. Avg position ${position.toFixed(1)}, CTR ${(ctr * 100).toFixed(1)}%.`,
        metrics: `GSC ${impressions} impressions, ${clicks} clicks, position ${position.toFixed(1)}, CTR ${(ctr * 100).toFixed(1)}%`,
        rawScore: opportunity,
      };
    })
    .filter((signal): signal is TopicSignal => signal !== null)
    .sort((a, b) => b.rawScore - a.rawScore)
    .slice(0, 30);
}
