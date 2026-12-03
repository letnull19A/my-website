// Cookie-consent state, shared between the banner (writes) and tracking
// loaders like GtmGate (reads). Persisted in localStorage; the decision is
// announced via a window CustomEvent so already-mounted client components
// react to it in the same session.
//
// Consent Mode v2: Google tags load for every visitor, but storage stays
// denied until the visitor explicitly accepts. The `default` command is
// emitted by the beforeInteractive bootstrap in the root layout (before GTM
// loads); `update` is pushed whenever the decision changes.

export type CookieConsent = 'accepted' | 'declined';

export const COOKIE_CONSENT_KEY = 'portfolio_cookie_consent';
export const COOKIE_CONSENT_EVENT = 'cookie-consent-change';

export type ConsentModeState = {
  ad_storage: 'granted' | 'denied';
  ad_user_data: 'granted' | 'denied';
  ad_personalization: 'granted' | 'denied';
  analytics_storage: 'granted' | 'denied';
};

export const CONSENT_MODE_DENIED: ConsentModeState = {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
};

export const CONSENT_MODE_GRANTED: ConsentModeState = {
  ad_storage: 'granted',
  ad_user_data: 'granted',
  ad_personalization: 'granted',
  analytics_storage: 'granted',
};

type DataLayerWindow = Window & { dataLayer?: unknown[] };

function pushConsentCommand(
  command: 'default' | 'update',
  state: ConsentModeState
): void {
  if (typeof window === 'undefined') return;
  const w = window as DataLayerWindow;
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push(['consent', command, state]);
}

/**
 * Inline bootstrap emitted as a beforeInteractive script from the root layout.
 * It runs before gtm.js: defines denied defaults and replays a stored "accepted"
 * decision, so returning visitors are measured from the first hit.
 */
export function getConsentModeBootstrapScript(): string {
  return [
    'window.dataLayer=window.dataLayer||[];',
    'function gtag(){dataLayer.push(arguments);}',
    `gtag('consent','default',${JSON.stringify({
      ...CONSENT_MODE_DENIED,
      wait_for_update: 500,
    })});`,
    'try{',
    `if(localStorage.getItem(${JSON.stringify(COOKIE_CONSENT_KEY)})==='accepted'){`,
    `gtag('consent','update',${JSON.stringify(CONSENT_MODE_GRANTED)});`,
    '}',
    '}catch(e){}',
  ].join('');
}

export function getCookieConsent(): CookieConsent | null {
  if (typeof window === 'undefined') return null;
  const value = window.localStorage.getItem(COOKIE_CONSENT_KEY);
  return value === 'accepted' || value === 'declined' ? value : null;
}

const ANALYTICS_COOKIE_PREFIXES = ['_ga', '_gid', '_gcl'];

/**
 * Consent Mode stops GA from writing/reading its cookies, but does not delete
 * existing ones. When consent is withdrawn, expire them explicitly.
 */
function clearAnalyticsCookies(): void {
  if (typeof document === 'undefined') return;
  const names = document.cookie
    .split(';')
    .map((cookie) => cookie.split('=')[0]?.trim())
    .filter(
      (name): name is string =>
        !!name && ANALYTICS_COOKIE_PREFIXES.some((p) => name.startsWith(p))
    );
  const host = window.location.hostname;
  const variants = ['', `; domain=${host}`, `; domain=.${host}`];
  for (const name of names) {
    for (const domain of variants) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
    }
  }
}

export function pushConsentUpdate(consent: CookieConsent): void {
  pushConsentCommand(
    'update',
    consent === 'accepted' ? CONSENT_MODE_GRANTED : CONSENT_MODE_DENIED
  );
  if (consent === 'declined') clearAnalyticsCookies();
}

export function setCookieConsent(consent: CookieConsent): void {
  window.localStorage.setItem(COOKIE_CONSENT_KEY, consent);
  pushConsentUpdate(consent);
  window.dispatchEvent(
    new CustomEvent<CookieConsent>(COOKIE_CONSENT_EVENT, { detail: consent })
  );
}
