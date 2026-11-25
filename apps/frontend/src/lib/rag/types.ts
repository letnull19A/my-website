export type RagSourceType = 'article' | 'case' | 'document';

export type RagVisibility = 'public' | 'internal';

export interface RagIngestInput {
  sourceId: string;
  sourceType: RagSourceType;
}

export interface RagIngestOutput {
  chunks: number;
}

export interface RagSourceDocument {
  metadata: Record<string, unknown>;
  sourceId: string;
  sourceSlug: string | null;
  sourceType: RagSourceType;
  text: string;
  title: string;
  visibility: RagVisibility;
}

export interface RagSearchResult {
  chunkIndex: number;
  content: string;
  metadata: Record<string, unknown> | null;
  similarity: number;
  sourceId: string;
  sourceSlug: string | null;
  sourceType: RagSourceType;
}
