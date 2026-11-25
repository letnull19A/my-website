import type { CollectionConfig } from 'payload';

import { isStaff } from '@/lib/payload/access';
import { deleteRagChunks } from '@/lib/rag/store';
import { queueRagIngest } from '@/lib/rag/queue';

const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
];

/**
 * Source files for the RAG pipeline.
 *
 * Files are private by default: only staff can list/download them. Extracted
 * chunks opt into public search through the `visibility` field.
 */
export const Documents: CollectionConfig = {
  slug: 'documents',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'filename', 'visibility', 'processingStatus', 'updatedAt'],
    description:
      'PDF/DOCX/TXT/MD документы для RAG. После загрузки текст извлекается в фоновой задаче и индексируется в pgvector.',
  },
  access: {
    read: ({ req: { user } }) => isStaff(user),
    create: ({ req: { user } }) => isStaff(user),
    update: ({ req: { user } }) => isStaff(user),
    delete: ({ req: { user } }) => isStaff(user),
  },
  upload: {
    staticDir: process.env.DOCUMENTS_DIR || 'documents',
    mimeTypes: DOCUMENT_MIME_TYPES,
  },
  hooks: {
    beforeValidate: [
      ({ data, req }) => {
        if (data && !data.title) {
          const filename = req.file?.name ?? (typeof data.filename === 'string' ? data.filename : '');
          data.title = filename.replace(/\.[^.]+$/, '') || 'Untitled document';
        }

        return data;
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        if (req.context?.skipRag || !doc.filename) return doc;

        await queueRagIngest(req.payload, 'document', String(doc.id), req);
        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await deleteRagChunks(req.payload, 'document', String(doc.id));
        return doc;
      },
    ],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'visibility',
      type: 'select',
      required: true,
      defaultValue: 'public',
      options: [
        { label: 'Public — можно цитировать в чате', value: 'public' },
        { label: 'Internal — только для админки', value: 'internal' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'processingStatus',
      type: 'select',
      required: true,
      defaultValue: 'queued',
      options: [
        { label: 'Queued', value: 'queued' },
        { label: 'Processing', value: 'processing' },
        { label: 'Ready', value: 'ready' },
        { label: 'Failed', value: 'failed' },
      ],
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      name: 'chunkCount',
      type: 'number',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      name: 'processingError',
      type: 'textarea',
      admin: {
        readOnly: true,
        condition: (data) => data?.processingStatus === 'failed',
      },
    },
  ],
};
