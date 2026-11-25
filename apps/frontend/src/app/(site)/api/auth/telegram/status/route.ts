import { getPayload } from 'payload';
import payloadConfig from '@payload-config';

import { getAdminChatId, getTelegramAdminUser } from '@/lib/auth/telegram/admin-user';
import { getActiveCode } from '@/lib/auth/telegram/codes';
import {
  getTelegramBotUrl,
  getTelegramConfig,
  getTelegramPolicy,
} from '@/lib/auth/telegram/config';
import { telegramError, telegramJson } from '@/lib/auth/telegram/http';
import { isUserLocked } from '@/lib/auth/telegram/lock';
import { rateLimit, requestKey } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const limit = rateLimit(requestKey(req, 'telegram-status'), 60, 10 * 60 * 1000);
  if (!limit.ok) {
    return telegramError(429, 'rate_limited', { retryAfter: limit.retryAfter });
  }

  const telegram = getTelegramConfig();
  const policy = getTelegramPolicy();

  if (!telegram) {
    return telegramJson({
      configured: false,
      adminConfigured: false,
      chatConfigured: false,
      locked: false,
      maxAttempts: policy.maxAttempts,
    });
  }

  const payload = await getPayload({ config: payloadConfig });
  const user = await getTelegramAdminUser(payload);

  if (!user) {
    return telegramJson({
      configured: true,
      adminConfigured: false,
      chatConfigured: false,
      locked: false,
      botUsername: telegram.botUsername,
      botUrl: getTelegramBotUrl(telegram.botUsername),
      maxAttempts: policy.maxAttempts,
    });
  }

  const chatConfigured = Boolean(getAdminChatId(user));
  const locked = isUserLocked(user);
  const activeCode = locked ? null : await getActiveCode(payload, user.id);
  const cooldownSeconds = activeCode
    ? Math.max(
        0,
        Math.ceil(
          (new Date(activeCode.createdAt).getTime() +
            policy.resendSeconds * 1000 -
            Date.now()) /
            1000,
        ),
      )
    : 0;

  return telegramJson({
    configured: true,
    adminConfigured: true,
    chatConfigured,
    locked,
    lockedUntil: locked ? user.lockUntil : null,
    hasActiveCode: Boolean(activeCode),
    codeExpiresAt: activeCode?.expiresAt ?? null,
    cooldownSeconds,
    botUsername: telegram.botUsername,
    botUrl: getTelegramBotUrl(telegram.botUsername),
    maxAttempts: policy.maxAttempts,
  });
}
