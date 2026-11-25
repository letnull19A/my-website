import type { CollectionConfig } from 'payload';

import { isAdmin } from '@/lib/payload/access';

/**
 * Server-side Telegram login sessions. The browser cookie contains a random
 * token; this collection stores only its HMAC and expiry.
 */
export const TelegramSessions: CollectionConfig = {
  slug: 'telegram-sessions',
  admin: {
    hidden: true,
  },
  access: {
    read: ({ req: { user } }) => isAdmin(user),
    create: ({ req: { user } }) => isAdmin(user),
    update: ({ req: { user } }) => isAdmin(user),
    delete: ({ req: { user } }) => isAdmin(user),
  },
  defaultSort: '-createdAt',
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'tokenHash',
      type: 'text',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'expiresAt',
      type: 'date',
      required: true,
      index: true,
    },
    {
      name: 'lastUsedAt',
      type: 'date',
    },
    {
      name: 'ip',
      type: 'text',
    },
    {
      name: 'userAgent',
      type: 'text',
    },
  ],
};
