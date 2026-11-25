export {};

const apiBase = (process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org').replace(
  /\/+$/,
  '',
);
const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const secret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
const siteUrl = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(
  /\/+$/,
  '',
);

if (!token) {
  throw new Error('TELEGRAM_BOT_TOKEN is required');
}

if (!secret) {
  throw new Error('TELEGRAM_WEBHOOK_SECRET is required (generate with: openssl rand -hex 32)');
}

if (!siteUrl) {
  throw new Error('SITE_URL is required');
}

if (!siteUrl.startsWith('https://')) {
  console.warn(
    '[telegram] WARNING: Telegram requires a public HTTPS webhook URL. Current SITE_URL is not HTTPS.',
  );
}

const webhookUrl = `${siteUrl}/api/telegram/webhook`;

const meResponse = await fetch(`${apiBase}/bot${token}/getMe`);
const me = (await meResponse.json().catch(() => null)) as
  | { ok?: boolean; result?: { username?: string }; description?: string }
  | null;

if (!meResponse.ok || !me?.ok) {
  throw new Error(`Telegram getMe failed: ${me?.description || meResponse.statusText}`);
}

console.log(`[telegram] bot: @${me.result?.username ?? 'unknown'}`);

const setResponse = await fetch(`${apiBase}/bot${token}/setWebhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['message'],
    drop_pending_updates: true,
  }),
});

const setResult = (await setResponse.json().catch(() => null)) as
  | { ok?: boolean; description?: string }
  | null;

if (!setResponse.ok || !setResult?.ok) {
  throw new Error(`Telegram setWebhook failed: ${setResult?.description || setResponse.statusText}`);
}

console.log(`[telegram] webhook set: ${webhookUrl}`);

if (!(process.env.TELEGRAM_BOT_USERNAME || '').trim() && me.result?.username) {
  console.log(
    `[telegram] set TELEGRAM_BOT_USERNAME=${me.result.username} to show the bot link on the login page`,
  );
}

const infoResponse = await fetch(`${apiBase}/bot${token}/getWebhookInfo`);
const info = (await infoResponse.json().catch(() => null)) as
  | { ok?: boolean; result?: { url?: string; last_error_message?: string } }
  | null;

if (info?.ok) {
  console.log(
    `[telegram] webhook info: url=${info.result?.url || '(empty)'}${
      info.result?.last_error_message ? `, last_error=${info.result.last_error_message}` : ''
    }`,
  );
}
