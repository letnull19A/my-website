import { setTelegramWebhook } from '@/lib/auth/telegram/setup';

export {};

const result = await setTelegramWebhook();

console.log(`[telegram] bot: @${result.botUsername || 'unknown'}`);
console.log(`[telegram] webhook set: ${result.webhookUrl}`);
console.log(
  `[telegram] webhook info: url=${result.webhookInfoUrl || '(empty)'}${
    result.lastError ? `, last_error=${result.lastError}` : ''
  }`,
);

if (!(process.env.TELEGRAM_BOT_USERNAME || '').trim() && result.botUsername) {
  console.log(
    `[telegram] set TELEGRAM_BOT_USERNAME=${result.botUsername} to show the bot link on the login page`,
  );
}
