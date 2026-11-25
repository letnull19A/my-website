import { getPayload } from 'payload';
import payloadConfig from '@payload-config';

import { AdminCliError, runAdminCommand } from '@/lib/admin-cli/run';
import { safeEqual } from '@/lib/auth/telegram/crypto';
import { getClientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

interface ControlBody {
  args?: unknown;
  command?: unknown;
}

function json(data: Record<string, unknown>, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/**
 * Internal management endpoint for `appctl`.
 *
 * It runs inside the live Next/Payload process, so commands see the same
 * in-memory rate-limit buckets as the public endpoints. Protected by
 * ADMIN_CLI_SECRET (or PAYLOAD_SECRET) and an appctl-only header.
 */
export async function POST(req: Request) {
  if (req.headers.get('origin') || req.headers.get('x-appctl') !== '1') {
    return json({ error: 'forbidden' }, 403);
  }

  const secret = (process.env.ADMIN_CLI_SECRET || process.env.PAYLOAD_SECRET || '').trim();
  if (!secret) {
    return json({ error: 'ADMIN_CLI_SECRET is not configured' }, 503);
  }

  const provided = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!safeEqual(provided, secret)) {
    return json({ error: 'unauthorized' }, 401);
  }

  const limit = rateLimit(`admin-cli:${getClientIp(req)}`, 60, 10 * 60 * 1000);
  if (!limit.ok) {
    return json({ error: 'rate_limited', retryAfter: limit.retryAfter }, 429);
  }

  let body: ControlBody;
  try {
    body = (await req.json()) as ControlBody;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  if (typeof body.command !== 'string' || !body.command) {
    return json({ error: 'command is required' }, 400);
  }

  const args = Array.isArray(body.args)
    ? body.args.filter((arg): arg is string => typeof arg === 'string')
    : [];

  try {
    const payload = await getPayload({ config: payloadConfig });
    const output = await runAdminCommand(payload, body.command, args);
    return json({ ok: true, output });
  } catch (error) {
    if (error instanceof AdminCliError) {
      return json({ error: error.message }, 400);
    }

    console.error('[admin-cli] command failed', error);
    return json({ error: 'command_failed' }, 500);
  }
}
