const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = 'openai/text-embedding-3-small';
const DEFAULT_DIMENSIONS = 1536;
const BATCH_SIZE = 32;

export function getEmbeddingsModel(): string {
  return (process.env.EMBEDDINGS_MODEL ?? '').trim() || DEFAULT_MODEL;
}

export function getEmbeddingsDimensions(): number {
  const raw = Number.parseInt(process.env.EMBEDDINGS_DIMENSIONS ?? '', 10);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_DIMENSIONS;
}

interface EmbeddingResponse {
  data?: Array<{ embedding?: number[]; index?: number }>;
  error?: { message?: string };
}

async function requestEmbeddings(input: string[]): Promise<number[][]> {
  const apiKey = (process.env.OPENROUTER_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  const baseUrl = (process.env.OPENROUTER_BASE_URL || DEFAULT_OPENROUTER_BASE_URL).replace(
    /\/$/,
    '',
  );
  const response = await fetch(`${baseUrl}/embeddings`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
      'X-Title': 'Letnull19A Portfolio RAG',
    },
    body: JSON.stringify({
      model: getEmbeddingsModel(),
      input,
    }),
  });

  const payload = (await response.json().catch(() => null)) as EmbeddingResponse | null;

  if (!response.ok) {
    const message = payload?.error?.message || response.statusText || 'unknown error';
    throw new Error(`OpenRouter embeddings failed (${response.status}): ${message}`);
  }

  const items = payload?.data
    ?.slice()
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const embeddings = items?.map((item) => item.embedding);

  if (!embeddings || embeddings.length !== input.length) {
    throw new Error('OpenRouter embeddings response has an unexpected shape');
  }

  const expectedDimensions = getEmbeddingsDimensions();
  for (const embedding of embeddings) {
    if (!Array.isArray(embedding) || embedding.length !== expectedDimensions) {
      throw new Error(
        `Embedding dimensions mismatch: expected ${expectedDimensions}, got ${embedding?.length ?? 0}. ` +
          'Update EMBEDDINGS_DIMENSIONS and the rag_chunks vector column together.',
      );
    }
  }

  return embeddings as number[][];
}

async function requestEmbeddingsWithRetry(input: string[]): Promise<number[][]> {
  try {
    return await requestEmbeddings(input);
  } catch (error) {
    if (!(error instanceof Error) || !/\(5\d\d\)|429/.test(error.message)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return requestEmbeddings(input);
  }
}

/** Embed texts in batches and return vectors in the same order as the input. */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const result: number[][] = [];
  for (let start = 0; start < texts.length; start += BATCH_SIZE) {
    const batch = texts.slice(start, start + BATCH_SIZE);
    result.push(...(await requestEmbeddingsWithRetry(batch)));
  }

  return result;
}
