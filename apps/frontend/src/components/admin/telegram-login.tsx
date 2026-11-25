'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

type Phase =
  | 'code'
  | 'idle'
  | 'loading'
  | 'locked'
  | 'sending'
  | 'unconfigured'
  | 'verifying';

interface StatusResponse {
  adminConfigured?: boolean;
  botUrl?: null | string;
  botUsername?: string;
  chatConfigured?: boolean;
  codeExpiresAt?: null | string;
  configured: boolean;
  cooldownSeconds?: number;
  hasActiveCode?: boolean;
  locked: boolean;
  lockedUntil?: null | string;
  maxAttempts?: number;
}

interface ApiError {
  attemptsRemaining?: number;
  error?: string;
  retryAfter?: number;
}

function formatRetry(seconds: number): string {
  if (seconds >= 60) {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} min`;
  }
  return `${seconds}s`;
}

function formatTime(value: null | string | undefined): string {
  if (!value) return '';
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function TelegramLogin() {
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [code, setCode] = useState('');
  const [error, setError] = useState<null | string>(null);
  const [notice, setNotice] = useState<null | string>(null);
  const [cooldown, setCooldown] = useState(0);
  const [expiresAt, setExpiresAt] = useState<null | string>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const applyStatus = useCallback((data: StatusResponse) => {
    setStatus(data);
    setCooldown(Math.max(0, data.cooldownSeconds ?? 0));
    setExpiresAt(data.codeExpiresAt ?? null);

    if (!data.configured || data.adminConfigured === false || data.chatConfigured === false) {
      setPhase('unconfigured');
      return;
    }

    if (data.locked) {
      setPhase('locked');
      return;
    }

    setPhase(data.hasActiveCode ? 'code' : 'idle');
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/telegram/status', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const data = (await response.json().catch(() => null)) as StatusResponse | null;

      if (!response.ok || !data) {
        setError('Could not check Telegram login status.');
        setPhase('unconfigured');
        return;
      }

      setError(null);
      applyStatus(data);
    } catch {
      setError('Could not check Telegram login status.');
      setPhase('unconfigured');
    }
  }, [applyStatus]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [refresh]);

  // While locked, poll so the page notices a Telegram /unblock automatically.
  useEffect(() => {
    if (phase !== 'locked') return;

    const timer = window.setInterval(() => {
      void refresh();
    }, 15_000);

    return () => window.clearInterval(timer);
  }, [phase, refresh]);

  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = window.setTimeout(() => {
      setCooldown((seconds) => Math.max(0, seconds - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (phase === 'code') {
      window.setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [phase]);

  const sendCode = async () => {
    const wasCodePhase = phase === 'code';
    setPhase('sending');
    setError(null);
    setNotice(null);

    try {
      const response = await fetch('/api/auth/telegram/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: '{}',
      });
      const data = (await response.json().catch(() => ({}))) as ApiError & {
        cooldownSeconds?: number;
        expiresAt?: string;
      };

      if (response.status === 423) {
        setPhase('locked');
        setStatus((current) => (current ? { ...current, locked: true } : current));
        return;
      }

      if (response.status === 429) {
        setCooldown(Math.max(1, data.retryAfter ?? 60));
        setError(
          data.error === 'too_many_requests'
            ? 'Too many codes requested. Try again later.'
            : `Please wait ${formatRetry(data.retryAfter ?? 60)} before requesting another code.`,
        );
        setPhase(wasCodePhase || status?.hasActiveCode ? 'code' : 'idle');
        return;
      }

      if (response.status === 503) {
        setPhase('unconfigured');
        setError('Telegram login is not configured on the server.');
        return;
      }

      if (!response.ok) {
        setPhase('idle');
        setError('Could not send the code to Telegram. Check the bot configuration.');
        return;
      }

      setCode('');
      setNotice('Code sent to Telegram.');
      setCooldown(Math.max(1, data.cooldownSeconds ?? 60));
      setExpiresAt(data.expiresAt ?? null);
      setStatus((current) =>
        current ? { ...current, hasActiveCode: true, cooldownSeconds: data.cooldownSeconds } : current,
      );
      setPhase('code');
    } catch {
      setPhase('idle');
      setError('Network error while requesting a login code.');
    }
  };

  const verifyCode = async (event: React.FormEvent) => {
    event.preventDefault();

    const clean = code.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setError('Enter the 6-digit code from Telegram.');
      return;
    }

    setPhase('verifying');
    setError(null);

    try {
      const response = await fetch('/api/auth/telegram/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ code: clean }),
      });
      const data = (await response.json().catch(() => ({}))) as ApiError & {
        redirect?: string;
      };

      if (response.ok) {
        window.location.assign(data.redirect || '/admin');
        return;
      }

      if (response.status === 423) {
        setPhase('locked');
        setStatus((current) => (current ? { ...current, locked: true } : current));
        return;
      }

      if (response.status === 401) {
        const attempts = data.attemptsRemaining ?? 0;
        setError(
          attempts > 0
            ? `Invalid code. ${attempts} attempt${attempts === 1 ? '' : 's'} left.`
            : 'Invalid code.',
        );
        setCode('');
        setPhase('code');
        window.setTimeout(() => inputRef.current?.focus(), 50);
        return;
      }

      if (response.status === 400 && data.error === 'code_expired') {
        setError('Code expired. Request a new code.');
        setCode('');
        setExpiresAt(null);
        setCooldown(0);
        setPhase('idle');
        return;
      }

      if (response.status === 429) {
        setCooldown(Math.max(1, data.retryAfter ?? 60));
        setError('Too many attempts. Try again later.');
        setPhase('code');
        return;
      }

      setError('Could not verify the code. Try again.');
      setPhase('code');
    } catch {
      setError('Network error while verifying the code.');
      setPhase('code');
    }
  };

  const botLabel = status?.botUsername ? `@${status.botUsername}` : 'the Telegram bot';
  const disabled = phase === 'sending' || phase === 'verifying';

  if (phase === 'loading') {
    return (
      <section className="telegram-login" aria-busy="true" aria-live="polite">
        <div className="telegram-login__card telegram-login__card--muted">
          Checking Telegram login…
        </div>
      </section>
    );
  }

  if (phase === 'unconfigured') {
    return (
      <section className="telegram-login" aria-live="polite">
        <div className="telegram-login__card">
          <p className="telegram-login__eyebrow">Telegram login</p>
          <h1 className="telegram-login__title">Sign-in is not configured</h1>
          <p className="telegram-login__text">
            Set <code>TELEGRAM_BOT_TOKEN</code>, <code>TELEGRAM_ADMIN_CHAT_ID</code>{' '}
            (or the user&apos;s Telegram chat ID) and <code>TELEGRAM_WEBHOOK_SECRET</code>,
            then restart the CMS.
          </p>
          {status?.configured && status.adminConfigured === false ? (
            <p className="telegram-login__text">
              No admin user exists yet. Run <code>pnpm seed</code> with{' '}
              <code>SEED_ADMIN_EMAIL</code>.
            </p>
          ) : null}
          {error ? <p className="telegram-login__error">{error}</p> : null}
        </div>
      </section>
    );
  }

  if (phase === 'locked') {
    return (
      <section className="telegram-login" aria-live="polite">
        <div className="telegram-login__card telegram-login__card--locked">
          <p className="telegram-login__eyebrow">Security lock</p>
          <h1 className="telegram-login__title">Login is locked</h1>
          <p className="telegram-login__text">
            Too many invalid codes. Send{' '}
            <code className="telegram-login__code-command">/unblock</code> to{' '}
            <strong>{botLabel}</strong> in Telegram. The lock is removed only by that
            command.
          </p>
          {status?.maxAttempts ? (
            <p className="telegram-login__hint">
              Locked after {status.maxAttempts} failed attempts.
            </p>
          ) : null}
          <div className="telegram-login__actions">
            {status?.botUrl ? (
              <a
                className="btn btn--style-primary btn--size-medium telegram-login__button"
                href={status.botUrl}
                rel="noreferrer"
                target="_blank"
              >
                <span className="btn__content">Open Telegram</span>
              </a>
            ) : null}
            <button
              className="btn btn--style-secondary btn--size-medium telegram-login__button"
              onClick={() => void refresh()}
              type="button"
            >
              <span className="btn__content">Check again</span>
            </button>
          </div>
          <p className="telegram-login__hint">
            This page checks the lock status automatically every 15 seconds.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="telegram-login" aria-live="polite">
      <div className="telegram-login__card">
        <p className="telegram-login__eyebrow">Passwordless access</p>
        <h1 className="telegram-login__title">Sign in with Telegram</h1>
        <p className="telegram-login__text">
          A 6-digit code will be sent to the owner&apos;s Telegram account. No password
          is required.
        </p>

        {notice ? <p className="telegram-login__notice">{notice}</p> : null}
        {error ? <p className="telegram-login__error">{error}</p> : null}

        {phase === 'idle' || phase === 'sending' ? (
          <div className="telegram-login__actions">
            <button
              className="btn btn--style-primary btn--size-medium telegram-login__button"
              disabled={disabled}
              onClick={() => void sendCode()}
              type="button"
            >
              <span className="btn__content">
                {phase === 'sending' ? 'Sending…' : 'Send code to Telegram'}
              </span>
            </button>
            {status?.botUrl ? (
              <a
                className="telegram-login__link"
                href={status.botUrl}
                rel="noreferrer"
                target="_blank"
              >
                Open {botLabel}
              </a>
            ) : null}
          </div>
        ) : (
          <form className="telegram-login__form" noValidate onSubmit={verifyCode}>
            <label className="telegram-login__label" htmlFor="telegram-login-code">
              Login code
            </label>
            <input
              aria-describedby="telegram-login-code-hint"
              aria-label="6-digit Telegram login code"
              autoComplete="one-time-code"
              className="telegram-login__code-input"
              disabled={disabled}
              id="telegram-login-code"
              inputMode="numeric"
              maxLength={6}
              name="code"
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                setError(null);
              }}
              pattern="[0-9]*"
              placeholder="000000"
              ref={inputRef}
              spellCheck={false}
              type="text"
              value={code}
            />
            <p className="telegram-login__hint" id="telegram-login-code-hint">
              {expiresAt
                ? `Code expires at ${formatTime(expiresAt)}.`
                : 'Enter the code from the Telegram message.'}
            </p>

            <div className="telegram-login__actions">
              <button
                className="btn btn--style-primary btn--size-medium telegram-login__button"
                disabled={disabled || code.length !== 6}
                type="submit"
              >
                <span className="btn__content">
                  {phase === 'verifying' ? 'Checking…' : 'Sign in'}
                </span>
              </button>
              <button
                className="btn btn--style-secondary btn--size-medium telegram-login__button"
                disabled={disabled || cooldown > 0}
                onClick={() => void sendCode()}
                type="button"
              >
                <span className="btn__content">
                  {cooldown > 0 ? `Resend in ${formatRetry(cooldown)}` : 'Send a new code'}
                </span>
              </button>
            </div>
          </form>
        )}

        <p className="telegram-login__hint telegram-login__hint--footer">
          Password login is disabled. Access is confirmed via the owner&apos;s Telegram
          account.
        </p>
      </div>
    </section>
  );
}
