import type { Payload } from 'payload';

import type { User } from '@/payload-types';

import { deleteUserCodes } from './codes';
import { getTelegramPolicy, INDEFINITE_LOCK_MS } from './config';
import { deleteUserSessions } from './sessions';

export interface FailedAttemptResult {
  attemptsRemaining: number;
  locked: boolean;
  lockUntil: null | string;
}

export function isUserLocked(user: Pick<User, 'lockUntil'>): boolean {
  return Boolean(user.lockUntil && new Date(user.lockUntil).getTime() > Date.now());
}

export async function registerFailedAttempt(
  payload: Payload,
  user: Pick<User, 'id' | 'loginAttempts'>,
): Promise<FailedAttemptResult> {
  const policy = getTelegramPolicy();
  const attempts = (user.loginAttempts ?? 0) + 1;

  if (attempts >= policy.maxAttempts) {
    const lockUntil = new Date(Date.now() + INDEFINITE_LOCK_MS).toISOString();

    await payload.update({
      collection: 'users',
      id: user.id,
      data: {
        loginAttempts: attempts,
        lockUntil,
      },
      overrideAccess: true,
    });

    // A lock must invalidate every existing browser session immediately.
    await Promise.all([
      deleteUserCodes(payload, user.id),
      deleteUserSessions(payload, user.id),
    ]);

    return { locked: true, attemptsRemaining: 0, lockUntil };
  }

  await payload.update({
    collection: 'users',
    id: user.id,
    data: { loginAttempts: attempts },
    overrideAccess: true,
  });

  return {
    locked: false,
    attemptsRemaining: policy.maxAttempts - attempts,
    lockUntil: null,
  };
}

/** Only the Telegram `/unblock` webhook should call this. */
export async function resetLoginLock(payload: Payload, userId: number | string): Promise<void> {
  await payload.update({
    collection: 'users',
    id: userId,
    data: {
      loginAttempts: 0,
      lockUntil: null,
    },
    overrideAccess: true,
  });

  await Promise.all([
    deleteUserCodes(payload, userId),
    deleteUserSessions(payload, userId),
  ]);
}

export async function markLoginSuccess(payload: Payload, userId: number | string): Promise<void> {
  await payload.update({
    collection: 'users',
    id: userId,
    data: {
      loginAttempts: 0,
      lockUntil: null,
      lastLoginAt: new Date().toISOString(),
    },
    overrideAccess: true,
  });
}
