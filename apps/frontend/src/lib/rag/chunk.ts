export interface TextChunk {
  content: string;
  index: number;
  tokens: number;
}

export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

/**
 * Split plain text into overlapping chunks at word boundaries.
 *
 * The output is deterministic for the same input, which keeps re-ingestion
 * idempotent: the same source produces the same `(chunk_index, content)` rows.
 */
export function chunkText(text: string, options: ChunkOptions = {}): TextChunk[] {
  const maxChars = options.maxChars ?? 1200;
  const overlapChars = Math.min(options.overlapChars ?? 180, Math.floor(maxChars / 2));

  const normalized = text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return [];
  if (normalized.length <= maxChars) {
    return [{ index: 0, content: normalized, tokens: estimateTokens(normalized) }];
  }

  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + maxChars, normalized.length);

    if (end < normalized.length) {
      const minBoundary = start + Math.floor(maxChars * 0.6);
      const slice = normalized.slice(minBoundary, end);
      const lastBoundary = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf(' '));

      if (lastBoundary > 0) {
        end = minBoundary + lastBoundary;
      }
    }

    const content = normalized.slice(start, end).trim();
    if (content) {
      chunks.push({ index: chunks.length, content, tokens: estimateTokens(content) });
    }

    if (end >= normalized.length) break;
    start = Math.max(end - overlapChars, start + 1);
  }

  return chunks;
}

/** Rough token estimate for cost/telemetry; embeddings are sized by characters. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
