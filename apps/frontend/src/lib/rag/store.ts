import { sql } from '@payloadcms/db-postgres';
import type { Payload } from 'payload';

import type { RagSearchResult, RagSourceType, RagVisibility } from './types';

export interface RagChunkInsert {
  chunkIndex: number;
  content: string;
  embedding: number[];
  tokens: number;
}

export interface RagChunkSource {
  metadata: Record<string, unknown>;
  sourceId: string;
  sourceSlug: string | null;
  sourceType: RagSourceType;
  visibility: RagVisibility;
}

function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

function drizzle(payload: Payload) {
  return payload.db.drizzle;
}

/** Remove every chunk that belongs to a source (article/case/document). */
export async function deleteRagChunks(
  payload: Payload,
  sourceType: RagSourceType,
  sourceId: string,
): Promise<void> {
  await drizzle(payload).execute(sql`
    DELETE FROM rag_chunks
    WHERE source_type = ${sourceType} AND source_id = ${sourceId}
  `);
}

/** Atomically replace all chunks for a source. */
export async function replaceRagChunks(
  payload: Payload,
  source: RagChunkSource,
  chunks: RagChunkInsert[],
): Promise<void> {
  const metadata = JSON.stringify(source.metadata);

  await drizzle(payload).transaction(async (tx) => {
    await tx.execute(sql`
      DELETE FROM rag_chunks
      WHERE source_type = ${source.sourceType} AND source_id = ${source.sourceId}
    `);

    for (const chunk of chunks) {
      await tx.execute(sql`
        INSERT INTO rag_chunks (
          source_type,
          source_id,
          source_slug,
          chunk_index,
          content,
          tokens,
          visibility,
          metadata,
          embedding
        ) VALUES (
          ${source.sourceType},
          ${source.sourceId},
          ${source.sourceSlug},
          ${chunk.chunkIndex},
          ${chunk.content},
          ${chunk.tokens},
          ${source.visibility},
          ${metadata}::jsonb,
          ${toVectorLiteral(chunk.embedding)}::vector
        )
      `);
    }
  });
}

/** Cosine-similarity search restricted to publicly quotable chunks. */
export async function searchRagByVector(
  payload: Payload,
  embedding: number[],
  limit = 6,
): Promise<RagSearchResult[]> {
  const vector = toVectorLiteral(embedding);
  const result = await drizzle(payload).execute(sql`
    SELECT
      source_type,
      source_id,
      source_slug,
      chunk_index,
      content,
      metadata,
      1 - (embedding <=> ${vector}::vector) AS similarity
    FROM rag_chunks
    WHERE visibility = 'public'
    ORDER BY embedding <=> ${vector}::vector
    LIMIT ${limit}
  `);

  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    sourceType: row.source_type as RagSourceType,
    sourceId: String(row.source_id),
    sourceSlug: (row.source_slug as string | null) ?? null,
    chunkIndex: Number(row.chunk_index),
    content: String(row.content),
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    similarity: Number(row.similarity),
  }));
}
