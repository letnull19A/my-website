import type { Payload } from 'payload';

import type { User } from '@/payload-types';

import { getTelegramConfig } from './config';

function isAdminUser(user: User): boolean {
  return Array.isArray(user.roles) && user.roles.includes('admin');
}

/**
 * Resolve the single owner account that receives login codes.
 * `TELEGRAM_ADMIN_EMAIL` is recommended; otherwise the first admin is used.
 */
export async function getTelegramAdminUser(payload: Payload): Promise<User | null> {
  const email = (process.env.TELEGRAM_ADMIN_EMAIL ?? '').trim();

  if (email) {
    const { docs } = await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    });

    const user = (docs[0] as User | undefined) ?? null;
    return user && isAdminUser(user) ? user : null;
  }

  const { docs } = await payload.find({
    collection: 'users',
    limit: 100,
    sort: 'id',
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  });

  return (docs.find((user) => isAdminUser(user as User)) as User | undefined) ?? null;
}

export function getAdminChatId(user: Pick<User, 'telegramChatId'>): string {
  return (user.telegramChatId ?? '').trim() || (process.env.TELEGRAM_ADMIN_CHAT_ID ?? '').trim();
}

export function chatMatches(
  chatId: number | string | undefined,
  chatUsername: string | undefined,
  expected: string,
): boolean {
  const target = expected.trim();
  if (!target) return false;

  if (target.startsWith('@')) {
    return chatUsername?.toLowerCase() === target.slice(1).toLowerCase();
  }

  return chatId !== undefined && String(chatId) === target;
}

export function getConfiguredBotUsername(): string {
  return getTelegramConfig()?.botUsername ?? '';
}
