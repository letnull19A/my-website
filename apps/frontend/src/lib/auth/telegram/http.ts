const NO_STORE = { 'Cache-Control': 'no-store' };

export function telegramJson(
  data: Record<string, unknown>,
  init?: ResponseInit,
): Response {
  const headers = new Headers(init?.headers);
  for (const [name, value] of Object.entries(NO_STORE)) {
    headers.set(name, value);
  }

  return Response.json(data, {
    ...init,
    headers,
  });
}

export function telegramError(
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Response {
  return telegramJson({ error, ...extra }, { status, headers });
}

/** Reject cross-site browser POSTs; requests without Origin (curl, server) pass. */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;

  const siteUrl = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (!siteUrl) return true;

  try {
    return new URL(origin).origin === new URL(siteUrl).origin;
  } catch {
    return false;
  }
}
