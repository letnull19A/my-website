import type { CollectionConfig } from 'payload';

import { clearTelegramSession } from '@/lib/auth/telegram/sessions';
import { telegramSessionStrategy } from '@/lib/auth/telegram/strategy';
import { getTelegramPolicy, INDEFINITE_LOCK_MS } from '@/lib/auth/telegram/config';
import { isAdmin } from '@/lib/payload/access';

const telegramPolicy = getTelegramPolicy();

/**
 * CMS users.
 *
 * Login is passwordless: the owner receives a six-digit code in Telegram and
 * exchanges it for an HttpOnly session cookie. Payload's local email/password
 * strategy is disabled, and the built-in lock fields (`loginAttempts`,
 * `lockUntil`) are driven by the Telegram OTP flow.
 */
export const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    // Keep the auth fields in the schema, but disable password login entirely.
    disableLocalStrategy: {
      enableFields: true,
      optionalPassword: true,
    },
    maxLoginAttempts: telegramPolicy.maxAttempts,
    // Every lock is indefinite; only the Telegram `/unblock` command clears it.
    lockTime: INDEFINITE_LOCK_MS,
    strategies: [
      {
        name: 'telegram-session',
        authenticate: telegramSessionStrategy,
      },
    ],
  },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'roles', 'lastLoginAt'],
  },
  access: {
    read: ({ req: { user } }) => Boolean(user),
    // First-user creation is intentionally seed-only; there is no public
    // registration and the local password strategy is disabled.
    create: ({ req: { user } }) => isAdmin(user),
    update: ({ id, req: { user } }) =>
      isAdmin(user) ||
      Boolean(user && typeof user === 'object' && 'id' in user && String(user.id) === String(id)),
    delete: ({ req: { user } }) => isAdmin(user),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        // The seed script creates the first owner with overrideAccess. Force
        // the admin role so the account can actually manage users and content.
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({
            collection: 'users',
            overrideAccess: true,
          });

          if (totalDocs === 0) {
            data.roles = ['admin'];
          }
        }

        return data;
      },
    ],
    afterLogout: [
      async ({ req }) => {
        await clearTelegramSession(req);
      },
    ],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
    },
    {
      name: 'roles',
      type: 'select',
      hasMany: true,
      required: true,
      defaultValue: ['editor'],
      saveToJWT: true,
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Editor', value: 'editor' },
      ],
      access: {
        update: ({ req: { user } }) => isAdmin(user),
      },
    },
    {
      name: 'telegramChatId',
      type: 'text',
      admin: {
        description:
          'Chat ID for login codes. Leave empty to use TELEGRAM_ADMIN_CHAT_ID. Use @username for channels.',
      },
    },
    {
      name: 'lastLoginAt',
      type: 'date',
      admin: {
        readOnly: true,
        position: 'sidebar',
      },
    },
  ],
};
