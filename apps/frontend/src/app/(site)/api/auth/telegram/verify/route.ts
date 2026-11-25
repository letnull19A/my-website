import { getPayload } from 'payload';
import payloadConfig from '@payload-config';

import { getAdminChatId, getTelegramAdminUser } from '@/lib/auth/telegram/admin-user';
import { sendLockNotice } from '@/lib/auth/telegram/api';
import { verifyLoginCode } from '@/lib/auth/telegram/codes';
import { getTelegramConfig } from '@/lib/auth/telegram/config';
import { isSameOrigin, telegramError, telegramJson } from '@/lib/auth/telegram/http';
import {
  isUserLocked,
  markLoginSuccess,
  registerFailedAttempt,
} from '@/lib/auth/telegram/lock';
import { createSession, sessionCookieHeader } from '@/lib/auth/telegram/sessions';
import { getClientIp, rateLimit, requestKey } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

interface VerifyBody {
  code?: unknown;
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return telegramError(403, 'forbidden');
  }

  const limit = rateLimit(requestKey(req, 'telegram-verify'), 10, 15 * 60 * 1000);
  if (!limit.ok) {
    return telegramError(429, 'rate_limited', { retryAfter: limit.retryAfter });
  }

  const telegram = getTelegramConfig();
  if (!telegram) {
    return telegramError(503, 'telegram_not_configured');
  }

  let body: VerifyBody = {};
  try {
    body = (await req.json()) as VerifyBody;
  } catch {
    return telegramError(400, 'invalid_request');
  }

  const code =
    typeof body.code === 'string' ? body.code.replace(/\D/g, '').slice(0, 6) : '';

  if (!/^\d{6}$/.test(code)) {
    return telegramError(400, 'invalid_code_format');
  }

  const payload = await getPayload({ config: payloadConfig });
  const user = await getTelegramAdminUser(payload);

  if (!user) {
    return telegramError(503, 'admin_not_configured');
  }

  if (isUserLocked(user)) {
    return telegramError(423, 'locked', { lockedUntil: user.lockUntil });
  }

  const result = await verifyLoginCode(payload, user, code);

  if (result === 'missing' || result === 'expired') {
    return telegramError(400, 'code_expired');
  }

  if (result === 'invalid') {
    const failure = await registerFailedAttempt(payload, user);

    if (failure.locked) {
      await sendLockNotice(telegram.botUsername, getAdminChatId(user)).catch((error) => {
        console.error('[telegram-auth] failed to send lock notice', error);
      });

      return telegramError(423, 'locked', { lockedUntil: failure.lockUntil });
    }

    return telegramError(401, 'invalid_code', {
      attemptsRemaining: failure.attemptsRemaining,
    });
  }

  try {
    await markLoginSuccess(payload, user.id);
    const session = await createSession(payload, user, {
      ip: getClientIp(req),
      userAgent: req.headers.get('user-agent'),
    });

    return telegramJson(
      { ok: true, redirect: '/admin' },
      {
        headers: {
          'Set-Cookie': sessionCookieHeader(session.token, session.expiresAt),
        },
      },
    );
  } catch (error) {
    console.error('[telegram-auth] failed to create session', error);
    return telegramError(500, 'internal_error');
  }
}
