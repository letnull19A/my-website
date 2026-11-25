import type { CollectionConfig } from 'payload';

import { isAdmin } from '@/lib/payload/access';

/**
 * Short-lived Telegram login codes. Only HMAC hashes are stored; the plaintext
 * six-digit code exists solely in the Telegram message.
 */
export const LoginCodes: CollectionConfig = {
  slug: 'login-codes',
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
      name: 'codeHash',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'expiresAt',
      type: 'date',
      required: true,
      index: true,
    },
    {
      name: 'attempts',
      type: 'number',
      required: true,
      defaultValue: 0,
    },
    {
      name: 'consumedAt',
      type: 'date',
    },
    {
      name: 'requestedFrom',
      type: 'text',
    },
  ],
};
