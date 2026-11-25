import { getPayload } from 'payload';
import config from '@payload-config';

import { rateLimit, requestKey } from '@/lib/rate-limit';
import { searchRag } from '@/lib/rag/search';

export const dynamic = 'force-dynamic';

interface SearchBody {
  limit?: number;
  query?: string;
}

/**
 * Public semantic search over published articles, cases and public documents.
 * Private `documents.visibility = 'internal'` chunks are filtered out in SQL.
 */
export async function POST(req: Request) {
  const limit = rateLimit(requestKey(req, 'rag-search'), 60, 10 * 60 * 1000);
  if (!limit.ok) {
    return Response.json(
      { error: 'Too many requests' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } },
    );
  }

  let body: SearchBody = {};
  try {
    body = (await req.json()) as SearchBody;
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (!query) {
    return Response.json({ error: 'query is required' }, { status: 400 });
  }

  try {
    const payload = await getPayload({ config });
    const limit = typeof body.limit === 'number' ? body.limit : 6;
    const results = await searchRag(payload, query, limit);
    return Response.json({ results });
  } catch (error) {
    console.error('[rag] search failed', error);
    return Response.json({ error: 'RAG search is unavailable' }, { status: 503 });
  }
}
