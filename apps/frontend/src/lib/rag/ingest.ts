import type { Payload } from 'payload';

import type { Article, Case, Document as CmsDocument } from '@/payload-types';

import { chunkText } from './chunk';
import { embedTexts } from './embed';
import { extractDocumentText } from './extract';
import { readUploadedDocument } from './files';
import { deleteRagChunks, replaceRagChunks } from './store';
import type { RagIngestInput, RagIngestOutput, RagSourceDocument } from './types';

function joinParts(parts: Array<null | string | undefined>): string {
  return parts
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join('\n\n');
}

async function loadArticle(payload: Payload, id: string): Promise<null | RagSourceDocument> {
  const article = (await payload.findByID({
    collection: 'articles',
    id,
    depth: 0,
    overrideAccess: true,
  })) as Article;

  if (article._status !== 'published') return null;

  return {
    sourceType: 'article',
    sourceId: String(article.id),
    sourceSlug: article.slug,
    visibility: 'public',
    title: article.title,
    text: joinParts([
      article.title,
      article.subtitle,
      article.description,
      article.category,
      article.content,
    ]),
    metadata: {
      kind: 'article',
      slug: article.slug,
      title: article.title,
      description: article.description,
      subtitle: article.subtitle,
      category: article.category,
      href: `/articles/${article.slug}`,
    },
  };
}

async function loadCase(payload: Payload, id: string): Promise<null | RagSourceDocument> {
  const caseStudy = (await payload.findByID({
    collection: 'cases',
    id,
    depth: 0,
    overrideAccess: true,
  })) as Case;

  if (caseStudy._status !== 'published') return null;

  return {
    sourceType: 'case',
    sourceId: String(caseStudy.id),
    sourceSlug: caseStudy.slug,
    visibility: 'public',
    title: caseStudy.title,
    text: joinParts([
      caseStudy.title,
      caseStudy.fullTitle,
      caseStudy.subtitle,
      caseStudy.description,
      caseStudy.role,
      caseStudy.meta?.role,
      caseStudy.meta?.stack,
      caseStudy.problem,
      caseStudy.solution,
      caseStudy.results,
    ]),
    metadata: {
      kind: 'case',
      slug: caseStudy.slug,
      title: caseStudy.title,
      description: caseStudy.description,
      subtitle: caseStudy.subtitle,
      role: caseStudy.role,
      href: `/cases/${caseStudy.slug}`,
      logo: caseStudy.logo,
    },
  };
}

async function loadDocument(payload: Payload, id: string): Promise<null | RagSourceDocument> {
  const document = (await payload.findByID({
    collection: 'documents',
    id,
    depth: 0,
    overrideAccess: true,
  })) as CmsDocument;

  if (!document.filename) {
    throw new Error('Document has no uploaded file');
  }

  const buffer = await readUploadedDocument(document);
  const extracted = await extractDocumentText(buffer, document.mimeType, document.filename);

  if (!extracted.trim()) {
    throw new Error('No text could be extracted from the document');
  }

  return {
    sourceType: 'document',
    sourceId: String(document.id),
    sourceSlug: null,
    visibility: document.visibility === 'internal' ? 'internal' : 'public',
    title: document.title,
    text: joinParts([document.title, extracted]),
    metadata: {
      kind: 'document',
      title: document.title,
      filename: document.filename,
    },
  };
}

async function loadSource(payload: Payload, input: RagIngestInput): Promise<null | RagSourceDocument> {
  switch (input.sourceType) {
    case 'article':
      return loadArticle(payload, input.sourceId);
    case 'case':
      return loadCase(payload, input.sourceId);
    case 'document':
      return loadDocument(payload, input.sourceId);
    default:
      throw new Error(`Unknown RAG source type: ${input.sourceType}`);
  }
}

/**
 * Rebuild the vector index for one source.
 *
 * Idempotent: existing chunks are deleted and re-inserted in one transaction,
 * so retries and repeated saves do not create duplicates.
 */
export async function ingestRagSource(
  payload: Payload,
  input: RagIngestInput,
): Promise<RagIngestOutput> {
  const source = await loadSource(payload, input);

  if (!source || !source.text.trim()) {
    await deleteRagChunks(payload, input.sourceType, input.sourceId);
    return { chunks: 0 };
  }

  const chunks = chunkText(source.text);
  if (chunks.length === 0) {
    await deleteRagChunks(payload, input.sourceType, input.sourceId);
    return { chunks: 0 };
  }

  const embeddings = await embedTexts(chunks.map((chunk) => chunk.content));

  await replaceRagChunks(
    payload,
    {
      sourceType: source.sourceType,
      sourceId: source.sourceId,
      sourceSlug: source.sourceSlug,
      visibility: source.visibility,
      metadata: source.metadata,
    },
    chunks.map((chunk, index) => ({
      chunkIndex: chunk.index,
      content: chunk.content,
      tokens: chunk.tokens,
      embedding: embeddings[index],
    })),
  );

  return { chunks: chunks.length };
}
