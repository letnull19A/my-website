import { normalizeUsername, requireTelegramConfig } from './config';

interface TelegramResponse {
  description?: string;
  ok?: boolean;
}

async function sendMessage(text: string, chatId?: string): Promise<void> {
  const config = requireTelegramConfig();
  const target = (chatId || config.chatId).trim();

  if (!target) {
    throw new Error('Telegram admin chat ID is not configured');
  }

  const response = await fetch(`${config.apiBaseUrl}/bot${config.token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: target,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const payload = (await response.json().catch(() => null)) as TelegramResponse | null;

  if (!response.ok || !payload?.ok) {
    throw new Error(
      `Telegram sendMessage failed (${response.status}): ${payload?.description || response.statusText}`,
    );
  }
}

export async function sendLoginCode(
  code: string,
  expiresInSeconds: number,
  chatId?: string,
): Promise<void> {
  const minutes = Math.max(1, Math.ceil(expiresInSeconds / 60));
  await sendMessage(
    [
      '🔐 <b>Portfolio CMS login code</b>',
      '',
      `<code>${code}</code>`,
      '',
      `Expires in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      "If it wasn't you, ignore this message.",
    ].join('\n'),
    chatId,
  );
}

export async function sendLockNotice(
  botUsername: string,
  chatId?: string,
): Promise<void> {
  const username = normalizeUsername(botUsername);
  const command = username ? `/unblock@${username}` : '/unblock';

  await sendMessage(
    [
      '🔒 <b>CMS login locked</b>',
      '',
      'Too many invalid login codes.',
      `Send <code>${command}</code> to this bot to unlock the account.`,
    ].join('\n'),
    chatId,
  );
}

export async function sendUnblockedNotice(chatId?: string): Promise<void> {
  await sendMessage(
    ['✅ <b>CMS login unlocked</b>', '', 'You can request a new login code.'].join('\n'),
    chatId,
  );
}

export async function sendHelpMessage(botUsername: string, chatId?: string): Promise<void> {
  const username = normalizeUsername(botUsername);
  const command = username ? `/unblock@${username}` : '/unblock';

  await sendMessage(
    [
      '<b>Portfolio CMS bot</b>',
      '',
      `Use <code>${command}</code> to unlock the admin login after too many failed code attempts.`,
    ].join('\n'),
    chatId,
  );
}
