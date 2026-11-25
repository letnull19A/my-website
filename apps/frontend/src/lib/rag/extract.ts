import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';

const MAX_EXTRACTED_CHARS = 2_000_000;

function clampText(text: string): string {
  return text.length > MAX_EXTRACTED_CHARS ? text.slice(0, MAX_EXTRACTED_CHARS) : text;
}

/** Extract plain text from PDF, DOCX, TXT or Markdown buffers. */
export async function extractDocumentText(
  buffer: Buffer,
  mimeType: string | null | undefined,
  filename: string,
): Promise<string> {
  const lower = filename.toLowerCase();

  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const result = await extractText(pdf, { mergePages: true });
    const text = Array.isArray(result.text) ? result.text.join('\n\n') : result.text;
    return clampText(text);
  }

  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lower.endsWith('.docx')
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return clampText(result.value);
  }

  return clampText(buffer.toString('utf8'));
}
