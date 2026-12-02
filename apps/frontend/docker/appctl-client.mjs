const HELP = `Portfolio CMS control

Usage:
  appctl <command> [options]

Auth:
  auth:status                 Show lock, attempts, codes and sessions
  auth:send-code              Send a fresh login code to the owner's Telegram
  auth:reset-limits [--force] Reset login attempts/lock, codes, sessions and in-memory limits
  auth:clear-codes            Invalidate pending login codes

Admin:
  admin:create [--email <email>] [--chat-id <id>] [--name <name>]
                              Create the first admin; only when no users exist

Articles:
  articles:status             Show the AI article topic queue
  articles:generate [--topic <id>]
                              Queue the next AI article generation
  articles:covers [--limit <n>] [--force]
                              Generate branded covers for articles without one

Radar:
  radar:status                Show topic radar config and recent discoveries
  radar:run                   Queue a topic radar scan now

Sessions:
  sessions:list               List active sessions
  sessions:revoke --all       Revoke every session for the owner
  sessions:revoke --id <id>   Revoke one session

Rate limits:
  rate-limit:reset            Clear in-memory HTTP rate-limit buckets now

Telegram:
  telegram:set-webhook        Register /api/telegram/webhook with Telegram

Database:
  migrate                     Apply pending Payload migrations

The Telegram-only unlock policy is enforced by default. auth:reset-limits
requires --force or ADMIN_CLI_ALLOW_UNLOCK=true.`;

const [command, ...args] = process.argv.slice(2);

if (!command || command === 'help' || command === '--help' || command === '-h') {
  console.log(HELP);
  process.exit(0);
}

const secret = (process.env.ADMIN_CLI_SECRET || process.env.PAYLOAD_SECRET || '').trim();
if (!secret) {
  console.error('ADMIN_CLI_SECRET (or PAYLOAD_SECRET) is required.');
  process.exit(1);
}

const port = process.env.PORT || '3000';
const url = `http://127.0.0.1:${port}/api/internal/ctl`;

let response;
try {
  response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
      'x-appctl': '1',
    },
    body: JSON.stringify({ command, args }),
    signal: AbortSignal.timeout(30_000),
  });
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(
    `CMS server is not reachable at 127.0.0.1:${port}. Start the container and use docker exec, or check PORT. (${message})`,
  );
  process.exit(1);
}

const data = await response.json().catch(() => null);

if (!response.ok || !data?.ok) {
  console.error(data?.error || `Command failed with HTTP ${response.status}.`);
  process.exit(1);
}

console.log(data.output ?? '');
