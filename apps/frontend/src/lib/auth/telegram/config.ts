const DEFAULT_API_BASE_URL = 'https://api.telegram.org';
const DEFAULT_OTP_TTL_SECONDS = 300;
const DEFAULT_RESEND_SECONDS = 60;
const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_SESSION_TTL_HOURS = 168;
const DEFAULT_MAX_CODES_PER_HOUR = 10;

/** Locks remain until `/unblock` is sent to the bot. */
export const INDEFINITE_LOCK_MS = 100 * 365 * 24 * 60 * 60 * 1000;

export interface TelegramConfig {
  apiBaseUrl: string;
  botUsername: string;
  chatId: string;
  token: string;
  webhookSecret: string;
}

export interface TelegramPolicy {
  maxAttempts: number;
  maxCodesPerHour: number;
  otpTtlSeconds: number;
  resendSeconds: number;
  secureCookies: boolean;
  sessionTtlHours: number;
}

function env(name: string): string {
  return (process.env[name] ?? '').trim();
}

function positiveInt(raw: string, fallback: number, min: number, max: number): number {
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(Math.max(value, min), max);
}

export function normalizeUsername(value: string): string {
  return value.replace(/^@+/, '').trim();
}

export function normalizeChatId(value: string): string {
  return value.trim();
}

export function getTelegramConfig(): TelegramConfig | null {
  const token = env('TELEGRAM_BOT_TOKEN');
  const webhookSecret = env('TELEGRAM_WEBHOOK_SECRET');

  // The webhook is the only unlock path, so login is not considered configured
  // without it. This prevents a permanent lockout from a missing secret.
  if (!token || !webhookSecret) return null;

  return {
    token,
    chatId: normalizeChatId(env('TELEGRAM_ADMIN_CHAT_ID')),
    botUsername: normalizeUsername(env('TELEGRAM_BOT_USERNAME')),
    webhookSecret,
    apiBaseUrl: (env('TELEGRAM_API_BASE_URL') || DEFAULT_API_BASE_URL).replace(/\/+$/, ''),
  };
}

export function requireTelegramConfig(): TelegramConfig {
  const config = getTelegramConfig();
  if (!config) {
    throw new Error('Telegram login is not configured: TELEGRAM_BOT_TOKEN / TELEGRAM_WEBHOOK_SECRET');
  }

  return config;
}

export function getTelegramPolicy(): TelegramPolicy {
  const siteUrl = env('SITE_URL') || env('NEXT_PUBLIC_SITE_URL');

  return {
    otpTtlSeconds: positiveInt(env('TELEGRAM_OTP_TTL_SECONDS'), DEFAULT_OTP_TTL_SECONDS, 60, 900),
    resendSeconds: positiveInt(env('TELEGRAM_OTP_RESEND_SECONDS'), DEFAULT_RESEND_SECONDS, 15, 600),
    maxAttempts: positiveInt(env('TELEGRAM_MAX_ATTEMPTS'), DEFAULT_MAX_ATTEMPTS, 3, 10),
    sessionTtlHours: positiveInt(env('TELEGRAM_SESSION_TTL_HOURS'), DEFAULT_SESSION_TTL_HOURS, 1, 720),
    maxCodesPerHour: positiveInt(env('TELEGRAM_MAX_CODES_PER_HOUR'), DEFAULT_MAX_CODES_PER_HOUR, 1, 100),
    secureCookies: siteUrl.startsWith('https://'),
  };
}

export function getTelegramBotUrl(username: string): string | null {
  const clean = normalizeUsername(username);
  return clean ? `https://t.me/${clean}` : null;
}
