import type { Payload } from 'payload';

import type { LoginCode, User } from '@/payload-types';

import { getTelegramPolicy } from './config';
import { generateOtp, hashCode, safeEqual } from './crypto';

export type VerifyCodeResult = 'expired' | 'invalid' | 'missing' | 'ok';

export interface CreatedLoginCode {
  code: string;
  expiresAt: string;
  id: number;
}

async function getLatestCode(payload: Payload, userId: number | string): Promise<LoginCode | null> {
  const { docs } = await payload.find({
    collection: 'login-codes',
    where: {
      user: { equals: userId },
      consumedAt: { exists: false },
    },
    sort: '-createdAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });

  return (docs[0] as LoginCode | undefined) ?? null;
}

export async function getActiveCode(
  payload: Payload,
  userId: number | string,
): Promise<LoginCode | null> {
  const code = await getLatestCode(payload, userId);
  if (!code) return null;

  if (new Date(code.expiresAt).getTime() <= Date.now()) {
    await deleteCode(payload, code.id);
    return null;
  }

  return code;
}

export async function countCodesLastHour(
  payload: Payload,
  userId: number | string,
): Promise<number> {
  const { totalDocs } = await payload.count({
    collection: 'login-codes',
    where: {
      user: { equals: userId },
      createdAt: { greater_than: new Date(Date.now() - 60 * 60 * 1000).toISOString() },
    },
    overrideAccess: true,
  });

  return totalDocs;
}

async function invalidateActiveCodes(payload: Payload, userId: number | string): Promise<void> {
  const { docs } = await payload.find({
    collection: 'login-codes',
    where: {
      user: { equals: userId },
      consumedAt: { exists: false },
    },
    limit: 100,
    depth: 0,
    overrideAccess: true,
  });

  for (const code of docs as LoginCode[]) {
    await payload.update({
      collection: 'login-codes',
      id: code.id,
      data: { consumedAt: new Date().toISOString() },
      overrideAccess: true,
    });
  }
}

async function cleanupOldCodes(payload: Payload, userId: number | string): Promise<void> {
  await payload.delete({
    collection: 'login-codes',
    where: {
      user: { equals: userId },
      createdAt: { less_than: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() },
    },
    overrideAccess: true,
  });
}

export async function createLoginCode(
  payload: Payload,
  user: Pick<User, 'id'>,
  requestedFrom: string,
): Promise<CreatedLoginCode> {
  const policy = getTelegramPolicy();
  const code = generateOtp();
  const expiresAt = new Date(Date.now() + policy.otpTtlSeconds * 1000).toISOString();

  // Only the newest code is valid. Consumed/expired rows are kept for the
  // hourly request counter, then cleaned up after 24 hours.
  await invalidateActiveCodes(payload, user.id);
  await cleanupOldCodes(payload, user.id);

  const created = await payload.create({
    collection: 'login-codes',
    data: {
      user: user.id,
      codeHash: hashCode(user.id, code),
      expiresAt,
      attempts: 0,
      requestedFrom,
    },
    overrideAccess: true,
  });

  return {
    id: created.id,
    code,
    expiresAt,
  };
}

export async function verifyLoginCode(
  payload: Payload,
  user: Pick<User, 'id'>,
  code: string,
): Promise<VerifyCodeResult> {
  const latest = await getLatestCode(payload, user.id);

  if (!latest) return 'missing';

  if (new Date(latest.expiresAt).getTime() <= Date.now()) {
    await deleteCode(payload, latest.id);
    return 'expired';
  }

  if (!safeEqual(latest.codeHash, hashCode(user.id, code))) {
    await payload.update({
      collection: 'login-codes',
      id: latest.id,
      data: { attempts: (latest.attempts ?? 0) + 1 },
      overrideAccess: true,
    });
    return 'invalid';
  }

  await payload.update({
    collection: 'login-codes',
    id: latest.id,
    data: { consumedAt: new Date().toISOString() },
    overrideAccess: true,
  });

  return 'ok';
}

export async function deleteCode(payload: Payload, id: number | string): Promise<void> {
  await payload.delete({
    collection: 'login-codes',
    id,
    overrideAccess: true,
  });
}

export async function deleteUserCodes(payload: Payload, userId: number | string): Promise<void> {
  await payload.delete({
    collection: 'login-codes',
    where: { user: { equals: userId } },
    overrideAccess: true,
  });
}
