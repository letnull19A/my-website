import { getPayload } from 'payload';
import payloadConfig from '@payload-config';

import { getAdminChatId, getTelegramAdminUser } from '@/lib/auth/telegram/admin-user';
import { sendLoginCode } from '@/lib/auth/telegram/api';
import {
  countCodesLastHour,
  createLoginCode,
  deleteCode,
  getActiveCode,
} from '@/lib/auth/telegram/codes';
import { getTelegramConfig, getTelegramPolicy } from '@/lib/auth/telegram/config';
import { isSameOrigin, telegramError, telegramJson } from '@/lib/auth/telegram/http';
import { isUserLocked } from '@/lib/auth/telegram/lock';
import { getClientIp, rateLimit, requestKey } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return telegramError(403, 'forbidden');
  }

  const limit = rateLimit(requestKey(req, 'telegram-request'), 5, 15 * 60 * 1000);
  if (!limit.ok) {
    return telegramError(429, 'rate_limited', { retryAfter: limit.retryAfter });
  }

  const telegram = getTelegramConfig();
  if (!telegram) {
    return telegramError(503, 'telegram_not_configured');
  }

  const payload = await getPayload({ config: payloadConfig });
  const user = await getTelegramAdminUser(payload);

  if (!user) {
    return telegramError(503, 'admin_not_configured');
  }

  if (isUserLocked(user)) {
    return telegramError(423, 'locked', { lockedUntil: user.lockUntil });
  }

  const chatId = getAdminChatId(user);
  if (!chatId) {
    return telegramError(503, 'telegram_chat_not_configured');
  }

  const policy = getTelegramPolicy();
  const activeCode = await getActiveCode(payload, user.id);

  if (activeCode) {
    const retryAfter = Math.max(
      0,
      Math.ceil(
        (new Date(activeCode.createdAt).getTime() +
          policy.resendSeconds * 1000 -
          Date.now()) /
          1000,
      ),
    );

    if (retryAfter > 0) {
      return telegramError(429, 'cooldown', { retryAfter });
    }
  }

  const codesLastHour = await countCodesLastHour(payload, user.id);
  if (codesLastHour >= policy.maxCodesPerHour) {
    return telegramError(429, 'too_many_requests', { retryAfter: 3600 });
  }

  let created: Awaited<ReturnType<typeof createLoginCode>>;
  try {
    created = await createLoginCode(payload, user, getClientIp(req));
  } catch (error) {
    console.error('[telegram-auth] failed to create login code', error);
    return telegramError(500, 'internal_error');
  }

  try {
    await sendLoginCode(created.code, policy.otpTtlSeconds, chatId);
  } catch (error) {
    await deleteCode(payload, created.id).catch(() => undefined);
    console.error('[telegram-auth] failed to send login code', error);
    return telegramError(502, 'telegram_send_failed');
  }

  return telegramJson({
    ok: true,
    expiresAt: created.expiresAt,
    cooldownSeconds: policy.resendSeconds,
  });
}
