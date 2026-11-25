import type { TaskConfig } from 'payload';

import { ingestRagSource } from '@/lib/rag/ingest';
import type { RagIngestInput, RagIngestOutput } from '@/lib/rag/types';

async function setDocumentStatus(
  payload: Parameters<typeof ingestRagSource>[0],
  id: string,
  data: {
    chunkCount?: number;
    processingError?: null | string;
    processingStatus: 'failed' | 'processing' | 'ready';
  },
): Promise<void> {
  try {
    await payload.update({
      collection: 'documents',
      id,
      data,
      overrideAccess: true,
      context: { skipRag: true },
    });
  } catch (error) {
    // The document may have been deleted while the job was running.
    console.error(`[rag] failed to update document ${id} status`, error);
  }
}

/**
 * Background ingestion task.
 *
 * Payload's `autoRun` cron drains the `rag` queue every minute. Keeping the
 * work in a task means admin requests never wait for PDF parsing or embeddings.
 */
export const ragIngestTask: TaskConfig<{
  input: RagIngestInput;
  output: RagIngestOutput;
}> = {
  slug: 'rag-ingest',
  label: 'RAG: ingest source',
  retries: 1,
  handler: async ({ input, req }) => {
    const { payload } = req;

    if (input.sourceType === 'document') {
      await setDocumentStatus(payload, input.sourceId, {
        processingStatus: 'processing',
        processingError: null,
      });
    }

    try {
      const output = await ingestRagSource(payload, input);

      if (input.sourceType === 'document') {
        await setDocumentStatus(payload, input.sourceId, {
          processingStatus: 'ready',
          chunkCount: output.chunks,
          processingError: null,
        });
      }

      return { output };
    } catch (error) {
      if (input.sourceType === 'document') {
        const message = error instanceof Error ? error.message : String(error);
        await setDocumentStatus(payload, input.sourceId, {
          processingStatus: 'failed',
          processingError: message.slice(0, 4000),
        });
      }

      throw error;
    }
  },
};
