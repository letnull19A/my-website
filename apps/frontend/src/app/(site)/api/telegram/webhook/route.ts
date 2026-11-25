import { getPayload } from 'payload';
import payloadConfig from '@payload-config';

import { chatMatches, getAdminChatId, getTelegramAdminUser } from '@/lib/auth/telegram/admin-user';
import { sendHelpMessage, sendUnblockedNotice } from '@/lib/auth/telegram/api';
import { getTelegramConfig } from '@/lib/auth/telegram/config';
import { safeEqual } from '@/lib/auth/telegram/crypto';
import { telegramJson } from '@/lib/auth/telegram/http';
import { resetLoginLock } from '@/lib/auth/telegram/lock';

export const dynamic = 'force-dynamic';

interface TelegramUpdate {
  message?: {
    chat?: {
      id?: number | string;
      username?: string;
    };
    from?: {
      is_bot?: boolean;
    };
    text?: string;
  };
}

export async function POST(req: Request) {
  const secret = (process.env.TELEGRAM_WEBHOOK_SECRET ?? '').trim();
  if (!secret) {
    return new Response('Webhook is not configured', { status: 503 });
  }

  const provided = req.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (!safeEqual(provided, secret)) {
    return new Response('Unauthorized', { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return telegramJson({ ok: true });
  }

  const message = update.message;
  const text = typeof message?.text === 'string' ? message.text.trim() : '';
  const chatId = message?.chat?.id;
  const chatUsername = message?.chat?.username;

  if (!text || chatId === undefined || message?.from?.is_bot) {
    return telegramJson({ ok: true });
  }

  const command = text.split(/\s+/)[0]?.split('@')[0]?.toLowerCase() ?? '';
  if (command !== '/unblock' && command !== '/start' && command !== '/help') {
    return telegramJson({ ok: true });
  }

  const telegram = getTelegramConfig();
  if (!telegram) {
    return new Response('Telegram is not configured', { status: 503 });
  }

  const payload = await getPayload({ config: payloadConfig });
  const user = await getTelegramAdminUser(payload);

  if (!user) {
    return telegramJson({ ok: true });
  }

  const expectedChatId = getAdminChatId(user);
  if (!chatMatches(chatId, chatUsername, expectedChatId)) {
    // Do not reveal whether the command was accepted.
    return telegramJson({ ok: true });
  }

  if (command === '/unblock') {
    await resetLoginLock(payload, user.id);
    await sendUnblockedNotice(String(chatId)).catch((error) => {
      console.error('[telegram-auth] failed to send unblock confirmation', error);
    });
    return telegramJson({ ok: true });
  }

  await sendHelpMessage(telegram.botUsername, String(chatId)).catch((error) => {
    console.error('[telegram-auth] failed to send help message', error);
  });

  return telegramJson({ ok: true });
}
