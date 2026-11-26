import type { CollectionConfig } from 'payload';

import { isStaff } from '@/lib/payload/access';

/**
 * Queue of article ideas for the scheduled AI writer.
 *
 * Editors add a topic and a brief; the `article-generate` job picks the oldest
 * queued item, writes an English Markdown article and links the result back.
 * Automation is opt-in through `ARTICLE_AUTOMATION_ENABLED`, but topics can be
 * prepared in advance.
 */
export const ArticleTopics: CollectionConfig = {
  slug: 'article-topics',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'publish', 'runAt', 'article'],
    group: 'Automation',
    description:
      'Article ideas for the scheduled AI writer. Add a topic and brief; the job creates the article.',
  },
  access: {
    read: ({ req: { user } }) => isStaff(user),
    create: ({ req: { user } }) => isStaff(user),
    update: ({ req: { user } }) => isStaff(user),
    delete: ({ req: { user } }) => isStaff(user),
  },
  defaultSort: 'runAt',
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'brief',
      type: 'textarea',
      required: true,
      admin: {
        rows: 6,
        description:
          'What the article should cover: angle, key points, examples, constraints. The model will not invent personal experience or metrics.',
      },
    },
    {
      name: 'signal',
      type: 'textarea',
      admin: {
        rows: 3,
        readOnly: true,
        description: 'Raw source metrics/summary used by the topic radar.',
      },
    },
    {
      name: 'rationale',
      type: 'textarea',
      admin: {
        rows: 3,
        readOnly: true,
        description: 'Why the radar selected this topic.',
      },
    },
    {
      name: 'category',
      type: 'text',
      defaultValue: 'ENGINEERING',
      admin: {
        position: 'sidebar',
        description: 'Пример: BACKEND // ARCHITECTURE',
      },
    },
    {
      name: 'source',
      type: 'select',
      defaultValue: 'manual',
      index: true,
      options: [
        { label: 'Manual', value: 'manual' },
        { label: 'Search Console', value: 'search-console' },
        { label: 'Hacker News', value: 'hacker-news' },
        { label: 'Reddit', value: 'reddit' },
        { label: 'GitHub', value: 'github' },
        { label: 'RSS', value: 'rss' },
      ],
      admin: {
        position: 'sidebar',
        description: 'Кто предложил тему: редактор или topic radar.',
      },
    },
    {
      name: 'sourceUrl',
      type: 'text',
      admin: {
        position: 'sidebar',
        description: 'Ссылка на сигнал: страница GSC, пост HN/Reddit, репозиторий.',
      },
    },
    {
      name: 'score',
      type: 'number',
      min: 0,
      max: 100,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Оценка релевантности от topic radar (0–100).',
      },
    },
    {
      name: 'discoveredAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: {
          pickerAppearance: 'dayAndTime',
        },
      },
    },
    {
      name: 'language',
      type: 'select',
      defaultValue: 'en',
      options: [
        { label: 'English', value: 'en' },
        { label: 'Russian', value: 'ru' },
      ],
      admin: {
        position: 'sidebar',
        description: 'Язык будущей статьи. По умолчанию English.',
      },
    },
    {
      name: 'publish',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description:
          'Опубликовать сразу после генерации. Выключите, чтобы получить draft для ревью.',
      },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'queued',
      required: true,
      index: true,
      options: [
        { label: 'Proposed', value: 'proposed' },
        { label: 'Queued', value: 'queued' },
        { label: 'Processing', value: 'processing' },
        { label: 'Done', value: 'done' },
        { label: 'Failed', value: 'failed' },
        { label: 'Skipped', value: 'skipped' },
        { label: 'Rejected', value: 'rejected' },
      ],
      admin: {
        position: 'sidebar',
        description: 'Ставьте обратно queued, чтобы повторить failed/skipped тему.',
      },
    },
    {
      name: 'runAt',
      type: 'date',
      defaultValue: () => new Date().toISOString(),
      admin: {
        position: 'sidebar',
        description: 'Не раньше этой даты. Позволяет отложить тему.',
        date: {
          pickerAppearance: 'dayAndTime',
        },
      },
    },
    {
      name: 'attempts',
      type: 'number',
      defaultValue: 0,
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      name: 'lastError',
      type: 'textarea',
      admin: {
        rows: 3,
        readOnly: true,
      },
    },
    {
      name: 'model',
      type: 'text',
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      name: 'generatedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: {
          pickerAppearance: 'dayAndTime',
        },
      },
    },
    {
      name: 'article',
      type: 'relationship',
      relationTo: 'articles',
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
  ],
};
