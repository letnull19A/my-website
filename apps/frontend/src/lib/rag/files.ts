import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export interface UploadedFile {
  _objectKey?: null | string;
  filename?: null | string;
  mimeType?: null | string;
  prefix?: null | string;
}

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    const accessKeyId = process.env.S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;

    s3Client = new S3Client({
      endpoint: process.env.S3_ENDPOINT || undefined,
      region: process.env.S3_REGION || 'auto',
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      // Omit credentials to use the AWS default provider chain (IAM roles).
      ...(accessKeyId && secretAccessKey
        ? { credentials: { accessKeyId, secretAccessKey } }
        : {}),
    });
  }

  return s3Client;
}

export function isS3Enabled(): boolean {
  return Boolean(process.env.S3_BUCKET);
}

/**
 * Read an uploaded document from S3 (production) or the local static dir
 * (development / fallback). The S3 key matches the storage plugin prefix.
 */
export async function readUploadedDocument(document: UploadedFile): Promise<Buffer> {
  if (!document.filename) {
    throw new Error('Document has no filename');
  }

  if (isS3Enabled()) {
    const prefix = (document.prefix || process.env.S3_DOCUMENTS_PREFIX || 'documents').replace(
      /^\/+|\/+$/g,
      '',
    );
    // The storage plugin persists the exact bucket key in `_objectKey`.
    const key = document._objectKey
      ? document._objectKey.replace(/^\/+/, '')
      : `${prefix}/${document.filename}`;

    const response = await getS3Client().send(
      new GetObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
      }),
    );

    if (!response.Body) {
      throw new Error(`S3 returned an empty body for documents/${document.filename}`);
    }

    return Buffer.from(await response.Body.transformToByteArray());
  }

  const dir = process.env.DOCUMENTS_DIR || 'documents';
  return readFile(path.resolve(process.cwd(), dir, document.filename));
}
