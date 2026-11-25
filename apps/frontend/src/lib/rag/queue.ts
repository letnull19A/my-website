import type { Payload, PayloadRequest } from 'payload';

import type { RagSourceType } from './types';

/**
 * Queue a background ingestion job. Jobs are processed by Payload's autoRun
 * cron (see `payload.config.ts`), so no separate worker is required.
 */
export async function queueRagIngest(
  payload: Payload,
  sourceType: RagSourceType,
  sourceId: string,
  req?: PayloadRequest,
): Promise<void> {
  await payload.jobs.queue({
    task: 'rag-ingest',
    input: { sourceType, sourceId },
    queue: 'rag',
    ...(req ? { req } : {}),
  });
}
