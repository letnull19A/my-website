import type { Payload, PayloadRequest } from 'payload';

import type { TelegramSession, User } from '@/payload-types';

import { getTelegramPolicy } from './config';
import { clearCookie, getCookie, serializeCookie } from './cookies';
import { generateSessionToken, hashSessionToken } from './crypto';

export const SESSION_COOKIE = 'payload-telegram-auth';

export interface SessionMeta {
  ip: string;
  userAgent: null | string;
}

export interface CreatedSession {
  expiresAt: string;
  token: string;
}

export async function createSession(
  payload: Payload,
  user: Pick<User, 'id'>,
  meta: SessionMeta,
): Promise<CreatedSession> {
  const policy = getTelegramPolicy();
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + policy.sessionTtlHours * 60 * 60 * 1000).toISOString();

  await payload.create({
    collection: 'telegram-sessions',
    data: {
      user: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt,
      lastUsedAt: new Date().toISOString(),
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    overrideAccess: true,
  });

  return { token, expiresAt };
}

export async function findSessionByToken(
  payload: Payload,
  token: string,
): Promise<TelegramSession | null> {
  const { docs } = await payload.find({
    collection: 'telegram-sessions',
    where: { tokenHash: { equals: hashSessionToken(token) } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });

  return (docs[0] as TelegramSession | undefined) ?? null;
}

export async function deleteSessionByToken(payload: Payload, token: string): Promise<void> {
  const session = await findSessionByToken(payload, token);
  if (!session) return;

  await payload.delete({
    collection: 'telegram-sessions',
    id: session.id,
    overrideAccess: true,
  });
}

export async function deleteUserSessions(payload: Payload, userId: number | string): Promise<void> {
  await payload.delete({
    collection: 'telegram-sessions',
    where: { user: { equals: userId } },
    overrideAccess: true,
  });
}

export function sessionCookieHeader(token: string, expiresAt: string): string {
  const policy = getTelegramPolicy();
  const maxAge = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));

  return serializeCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: policy.secureCookies,
    sameSite: 'Lax',
    path: '/',
    maxAge,
  });
}

export function clearSessionCookieHeader(): string {
  const policy = getTelegramPolicy();

  return clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: policy.secureCookies,
    sameSite: 'Lax',
    path: '/',
  });
}

/** Used by the collection `afterLogout` hook. */
export async function clearTelegramSession(req: PayloadRequest): Promise<void> {
  const token = getCookie(req.headers, SESSION_COOKIE);

  if (token) {
    await deleteSessionByToken(req.payload, token);
  }

  const headers = new Headers(req.responseHeaders);
  headers.append('Set-Cookie', clearSessionCookieHeader());
  req.responseHeaders = headers;
}
