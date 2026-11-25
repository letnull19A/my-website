import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres';

/**
 * Raw vector table for the RAG pipeline.
 *
 * Payload collections cannot express `vector(1536)` or an HNSW index, so this
 * table is managed by a hand-written migration. Keep the dimension in sync with
 * EMBEDDINGS_DIMENSIONS and the embedding model.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector;`);

  await db.execute(sql`
    CREATE TABLE "rag_chunks" (
      "id" bigserial PRIMARY KEY NOT NULL,
      "source_type" text NOT NULL,
      "source_id" text NOT NULL,
      "source_slug" text,
      "chunk_index" integer NOT NULL,
      "content" text NOT NULL,
      "tokens" integer,
      "visibility" text DEFAULT 'public' NOT NULL,
      "metadata" jsonb,
      "embedding" vector(1536) NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    );
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX "rag_chunks_source_chunk_idx"
      ON "rag_chunks" ("source_type", "source_id", "chunk_index");
  `);

  await db.execute(sql`
    CREATE INDEX "rag_chunks_visibility_idx" ON "rag_chunks" ("visibility");
  `);

  await db.execute(sql`
    CREATE INDEX "rag_chunks_embedding_idx"
      ON "rag_chunks" USING hnsw ("embedding" vector_cosine_ops);
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE IF EXISTS "rag_chunks" CASCADE;`);
}
