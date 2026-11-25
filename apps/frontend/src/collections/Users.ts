import type { CollectionConfig } from 'payload';

import { isAdmin } from '@/lib/payload/access';

/**
 * CMS users. Payload handles email/password auth, sessions and the admin UI.
 *
 * Roles are intentionally simple:
 * - `admin`  — can manage users, content and documents;
 * - `editor` — can manage content and documents.
 */
export const Users: CollectionConfig = {
  slug: 'users',
  auth: true,
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'roles'],
  },
  access: {
    read: ({ req: { user } }) => Boolean(user),
    create: async ({ req }) => {
      // Payload's first-user flow creates the first admin. After that only
      // existing admins may create users, so public registration stays closed.
      const { totalDocs } = await req.payload.count({
        collection: 'users',
        overrideAccess: true,
      });

      return totalDocs === 0 || isAdmin(req.user);
    },
    update: ({ id, req: { user } }) =>
      isAdmin(user) ||
      Boolean(user && typeof user === 'object' && 'id' in user && String(user.id) === String(id)),
    delete: ({ req: { user } }) => isAdmin(user),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        // First-user registration sends only email/password; force the admin
        // role so the owner can actually manage users and content.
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
        // Collection-level access already restricts creation to admins (or
        // the first user), so only role changes need an extra guard.
        update: ({ req: { user } }) => isAdmin(user),
      },
    },
  ],
};
