const DEFAULT_API_BASE_URL = 'https://api.telegram.org';

export interface WebhookSetupResult {
  botUsername: string;
  webhookUrl: string;
  webhookInfoUrl: string;
  lastError?: string;
}

function env(name: string): string {
  return (process.env[name] ?? '').trim();
}

async function telegram<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const payload = (await response.json().catch(() => null)) as
    | { description?: string; ok?: boolean; result?: T }
    | null;

  if (!response.ok || !payload?.ok) {
    throw new Error(
      `Telegram API failed (${response.status}): ${payload?.description || response.statusText}`,
    );
  }

  return payload.result as T;
}

/** Registers /api/telegram/webhook with Telegram. Safe to run repeatedly. */
export async function setTelegramWebhook(): Promise<WebhookSetupResult> {
  const apiBase = (env('TELEGRAM_API_BASE_URL') || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  const token = env('TELEGRAM_BOT_TOKEN');
  const secret = env('TELEGRAM_WEBHOOK_SECRET');
  const siteUrl = (env('SITE_URL') || env('NEXT_PUBLIC_SITE_URL')).replace(/\/+$/, '');

  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is required');
  if (!secret) {
    throw new Error('TELEGRAM_WEBHOOK_SECRET is required (openssl rand -hex 32)');
  }
  if (!siteUrl) throw new Error('SITE_URL is required');

  if (!siteUrl.startsWith('https://')) {
    console.warn(
      '[telegram] WARNING: Telegram requires a public HTTPS webhook URL. Current SITE_URL is not HTTPS.',
    );
  }

  const me = await telegram<{ username?: string }>(`${apiBase}/bot${token}/getMe`);
  const webhookUrl = `${siteUrl}/api/telegram/webhook`;

  await telegram<boolean>(`${apiBase}/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ['message'],
      drop_pending_updates: true,
    }),
  });

  const info = await telegram<{ last_error_message?: string; url?: string }>(
    `${apiBase}/bot${token}/getWebhookInfo`,
  );

  return {
    botUsername: me.username ?? '',
    webhookUrl,
    webhookInfoUrl: info.url ?? '',
    lastError: info.last_error_message,
  };
}
