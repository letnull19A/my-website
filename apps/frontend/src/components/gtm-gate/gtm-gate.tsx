'use client';

import { useEffect } from 'react';
import { GoogleTagManager } from '@next/third-parties/google';
import { GTM_ID } from '@/lib/site';
import {
  COOKIE_CONSENT_KEY,
  getCookieConsent,
  pushConsentUpdate,
} from '@/lib/consent';

/**
 * Loads Google Tag Manager for every visitor, together with Google Consent
 * Mode v2: the beforeInteractive bootstrap in the root layout pushes denied
 * defaults before gtm.js, and CookieBanner pushes a consent `update` on the
 * visitor's choice. GTM therefore always runs (cookieless pings before
 * consent), while storage and ads signals stay gated.
 */
export const GtmGate: React.FC = () => {
  useEffect(() => {
    // `accepted` is replayed by the beforeInteractive bootstrap; here we only
    // make sure a stored `declined` also expires any leftover GA cookies.
    if (getCookieConsent() === 'declined') pushConsentUpdate('declined');

    // A decision changed in another tab: localStorage is shared, the custom
    // event is not, so mirror the state from the storage event.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== COOKIE_CONSENT_KEY) return;
      const consent = getCookieConsent();
      if (consent) pushConsentUpdate(consent);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return <GoogleTagManager gtmId={GTM_ID} />;
};
