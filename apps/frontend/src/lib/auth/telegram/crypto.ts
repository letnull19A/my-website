import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

function getSecret(): string {
  const secret = (process.env.PAYLOAD_SECRET ?? '').trim();
  if (!secret) {
    throw new Error('PAYLOAD_SECRET is required for Telegram login');
  }

  return secret;
}

function hmac(value: string): string {
  return createHmac('sha256', getSecret()).update(value).digest('hex');
}

/** HMAC keeps 6-digit codes safe at rest without storing the plaintext code. */
export function hashCode(userId: number | string, code: string): string {
  return hmac(`telegram-otp:${String(userId)}:${code}`);
}

export function hashSessionToken(token: string): string {
  return hmac(`telegram-session:${token}`);
}

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
