import { NextResponse, type NextRequest } from 'next/server';

const PRIMARY_HOST = 'aleksei-volkov.com';

/**
 * Hosts that should permanently point at the primary domain.
 * `www` variants are included so canonical URLs have a single host.
 */
const REDIRECT_HOSTS = new Set([
  'letnull19a.com',
  'www.letnull19a.com',
  'www.aleksei-volkov.com',
]);

function requestHost(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-host');
  const raw = forwarded?.split(',')[0]?.trim() || req.headers.get('host') || '';
  return raw.split(':')[0].trim().toLowerCase();
}

export function middleware(req: NextRequest) {
  const host = requestHost(req);

  if (!REDIRECT_HOSTS.has(host)) {
    return NextResponse.next();
  }

  // Keep API routes reachable on the old host during DNS/webhook transitions.
  // Public pages still get a single canonical origin.
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();
  url.protocol = 'https:';
  url.host = PRIMARY_HOST;
  url.port = '';

  return NextResponse.redirect(url, 301);
}

export const config = {
  matcher: ['/((?!_next/|favicon.ico|robots.txt|sitemap.xml).*)'],
};
