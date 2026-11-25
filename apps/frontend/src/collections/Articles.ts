import type { CollectionConfig } from 'payload';

import { isStaff } from '@/lib/payload/access';
import { slugify } from '@/lib/payload/slug';
import { deleteRagChunks } from '@/lib/rag/store';
import { queueRagIngest } from '@/lib/rag/queue';

/**
 * Blog articles.
 *
 * `content` stays Markdown on purpose: the public site renders it with
 * `react-markdown` + GFM, and migrating to Lexical would change the visual
 * output. The Markdown textarea can be replaced with a rich-text field later
 * without changing the public URLs.
 */
export const Articles: CollectionConfig = {
  slug: 'articles',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'date', 'category', '_status'],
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
  defaultSort: '-date',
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
          await queueRagIngest(req.payload, 'article', String(doc.id), req);
        } else {
          await deleteRagChunks(req.payload, 'article', String(doc.id));
        }

        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await deleteRagChunks(req.payload, 'article', String(doc.id));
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
        description: 'Публичный URL: /articles/<slug>. Генерируется из title, можно изменить вручную.',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      required: true,
    },
    {
      name: 'subtitle',
      type: 'text',
      required: true,
    },
    {
      name: 'date',
      type: 'date',
      required: true,
      admin: {
        position: 'sidebar',
        date: {
          pickerAppearance: 'dayOnly',
          displayFormat: 'yyyy-MM-dd',
        },
      },
    },
    {
      name: 'readTime',
      type: 'text',
      required: true,
      admin: {
        position: 'sidebar',
        description: 'Например: 4 MIN READ',
      },
    },
    {
      name: 'category',
      type: 'text',
      required: true,
      admin: {
        position: 'sidebar',
        description: 'Например: BACKEND // ARCHITECTURE',
      },
    },
    {
      name: 'content',
      type: 'textarea',
      required: true,
      admin: {
        rows: 24,
        description: 'Markdown + GFM. Рендерится компонентом markdown-renderer.',
      },
    },
    {
      name: 'coverImage',
      type: 'upload',
      relationTo: 'media',
      admin: {
        position: 'sidebar',
        description: 'Если задано, используется вместо coverImageSrc.',
      },
    },
    {
      name: 'coverImageSrc',
      type: 'text',
      admin: {
        position: 'sidebar',
        description: 'Legacy-путь к обложке, например /images/stack-cube-frontend.webp.',
      },
    },
    {
      name: 'linkedinHref',
      type: 'text',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'telegramHref',
      type: 'text',
      admin: {
        position: 'sidebar',
      },
    },
  ],
};
