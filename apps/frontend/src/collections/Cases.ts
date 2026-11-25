import type { CollectionConfig } from 'payload';

import { isStaff } from '@/lib/payload/access';
import { slugify } from '@/lib/payload/slug';
import { queueRagIngest } from '@/lib/rag/queue';
import { deleteRagChunks } from '@/lib/rag/store';

/**
 * Portfolio case studies.
 *
 * The public contract (`CaseCardProps`) expects `logo`/`previewImageSrc` as
 * strings. `logo` stays a plain text field so repository icons keep working,
 * while `previewImage` is an optional upload that takes precedence over the
 * legacy `previewImageSrc` path.
 */
export const Cases: CollectionConfig = {
  slug: 'cases',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'role', '_status'],
  },
  access: {
    read: ({ req: { user } }) => {
      if (user) return true;
      return { _status: { equals: 'published' } };
    },
    create: ({ req: { user } }) => isStaff(user),
    update: ({ req: { user } }) => isStaff(user),
    delete: ({ req: { user } }) => isStaff(user),
  },
  versions: {
    drafts: true,
  },
  defaultSort: 'title',
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (data && !data.slug && typeof data.title === 'string') {
          data.slug = slugify(data.title);
        }

        return data;
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        if (req.context?.skipRag) return doc;

        if (doc._status === 'published') {
          await queueRagIngest(req.payload, 'case', String(doc.id), req);
        } else {
          await deleteRagChunks(req.payload, 'case', String(doc.id));
        }

        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await deleteRagChunks(req.payload, 'case', String(doc.id));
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
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        description: 'Публичный URL: /cases/<slug>. Генерируется из title, можно изменить вручную.',
      },
    },
    {
      name: 'role',
      type: 'text',
      required: true,
      admin: {
        description: 'Короткая роль для карточки, например FULLSTACK.',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      required: true,
    },
    {
      name: 'fullTitle',
      type: 'textarea',
      required: true,
      admin: {
        description: 'Заголовок детальной страницы.',
      },
    },
    {
      name: 'subtitle',
      type: 'textarea',
      required: true,
    },
    {
      name: 'actions',
      type: 'array',
      labels: {
        singular: 'Action',
        plural: 'Actions',
      },
      fields: [
        {
          name: 'key',
          type: 'text',
          required: true,
          admin: {
            description: 'Стабильный id действия, например view или try.',
          },
        },
        {
          name: 'label',
          type: 'text',
          required: true,
        },
        {
          name: 'href',
          type: 'text',
          required: true,
        },
        {
          name: 'emphasis',
          type: 'select',
          defaultValue: 'secondary',
          options: [
            { label: 'Primary', value: 'primary' },
            { label: 'Secondary', value: 'secondary' },
          ],
        },
      ],
    },
    {
      name: 'meta',
      type: 'group',
      fields: [
        { name: 'role', type: 'text', required: true },
        { name: 'duration', type: 'text', required: true },
        { name: 'status', type: 'text', required: true },
        { name: 'stack', type: 'text', required: true },
      ],
    },
    {
      name: 'problem',
      type: 'textarea',
      required: true,
    },
    {
      name: 'solution',
      type: 'textarea',
      required: true,
    },
    {
      name: 'results',
      type: 'textarea',
      required: true,
    },
    {
      name: 'logo',
      type: 'text',
      required: true,
      admin: {
        position: 'sidebar',
        description: 'Путь к логотипу, например /icons/speka-logo.svg.',
      },
    },
    {
      name: 'previewImage',
      type: 'upload',
      relationTo: 'media',
      admin: {
        position: 'sidebar',
        description: 'Если задано, используется вместо previewImageSrc.',
      },
    },
    {
      name: 'previewImageSrc',
      type: 'text',
      admin: {
        position: 'sidebar',
        description: 'Legacy-путь к изображению, например /images/process-step-1.webp.',
      },
    },
    {
      name: 'previewCaption',
      type: 'text',
      admin: {
        position: 'sidebar',
      },
    },
  ],
};
