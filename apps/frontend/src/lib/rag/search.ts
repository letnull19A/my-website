import type { Payload } from 'payload';

import { embedTexts } from './embed';
import { searchRagByVector } from './store';
import type { RagSearchResult } from './types';

export const DEFAULT_RAG_LIMIT = 6;

/** Embed a user question and return the most similar public chunks. */
export async function searchRag(
  payload: Payload,
  query: string,
  limit = DEFAULT_RAG_LIMIT,
): Promise<RagSearchResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  const [embedding] = await embedTexts([clean]);
  return searchRagByVector(payload, embedding, Math.min(Math.max(limit, 1), 20));
}

export function formatRagContext(results: RagSearchResult[]): string {
  return results
    .map((result, index) => {
      const title = typeof result.metadata?.title === 'string' ? result.metadata.title : result.sourceType;
      const href = typeof result.metadata?.href === 'string' ? ` (${result.metadata.href})` : '';
      return `[${index + 1}] ${title}${href}\n${result.content}`;
    })
    .join('\n\n---\n\n');
}
