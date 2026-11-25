import type { AuthStrategyFunction, AuthStrategyResult } from 'payload';

import type { User } from '@/payload-types';

import { getCookie } from './cookies';
import { isUserLocked } from './lock';
import {
  clearSessionCookieHeader,
  findSessionByToken,
  SESSION_COOKIE,
} from './sessions';

function expiredCookieResult(): AuthStrategyResult {
  return {
    user: null,
    responseHeaders: new Headers({
      'Set-Cookie': clearSessionCookieHeader(),
    }),
  };
}

/**
 * Passwordless Payload auth: the cookie contains a random session token, while
 * the database stores only its HMAC. There is no JWT and no password strategy.
 */
export const telegramSessionStrategy: AuthStrategyFunction = async ({
  headers,
  payload,
}) => {
  const token = getCookie(headers, SESSION_COOKIE);
  if (!token) return { user: null };

  try {
    const session = await findSessionByToken(payload, token);

    if (!session) return expiredCookieResult();

    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      await payload.delete({
        collection: 'telegram-sessions',
        id: session.id,
        overrideAccess: true,
      });
      return expiredCookieResult();
    }

    const userId = typeof session.user === 'object' ? session.user.id : session.user;
    const user = (await payload.findByID({
      collection: 'users',
      id: userId,
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    })) as User | null;

    if (!user || isUserLocked(user)) {
      await payload.delete({
        collection: 'telegram-sessions',
        id: session.id,
        overrideAccess: true,
      });
      return expiredCookieResult();
    }

    // Avoid a write on every request.
    const lastUsedAt = session.lastUsedAt ? new Date(session.lastUsedAt).getTime() : 0;
    if (Date.now() - lastUsedAt > 60 * 60 * 1000) {
      await payload.update({
        collection: 'telegram-sessions',
        id: session.id,
        data: { lastUsedAt: new Date().toISOString() },
        overrideAccess: true,
      });
    }

    return {
      user: {
        ...user,
        collection: 'users',
        _strategy: 'telegram-session',
      },
    };
  } catch (error) {
    console.error('[telegram-auth] strategy failed', error);
    return { user: null };
  }
};
