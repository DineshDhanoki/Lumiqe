'use client';

import { useEffect, useRef, useState } from 'react';

const DISMISS_KEY = 'lumiqe-verify-banner-dismissed';

export default function EmailVerificationBanner() {
    const [verified, setVerified] = useState<boolean | null>(null);
    const [dismissed, setDismissed] = useState(false);
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const [lookupError, setLookupError] = useState('');
    const [checking, setChecking] = useState(false);
    const inFlight = useRef(false);
    const lookupInFlight = useRef(false);

    async function checkVerification() {
        if (lookupInFlight.current) return;
        lookupInFlight.current = true;
        setChecking(true);
        setLookupError('');
        try {
            const response = await fetch('/api/proxy/auth/me');
            if (!response.ok) {
                setLookupError(response.status === 401
                    ? 'Please sign in again to check your email verification status.'
                    : 'Could not check your email verification status. Please retry.');
                return;
            }
            const data = await response.json();
            if (typeof data?.email_verified !== 'boolean') {
                setLookupError('Could not check your email verification status. Please retry.');
                return;
            }
            setVerified(data.email_verified);
        } catch {
            setLookupError('Could not check your email verification status. Check your connection and retry.');
        } finally {
            lookupInFlight.current = false;
            setChecking(false);
        }
    }

    useEffect(() => {
        // Don't re-show if user dismissed this session
        if (sessionStorage.getItem(DISMISS_KEY)) {
            setDismissed(true);
            return;
        }

        void checkVerification();
    }, []);

    function handleDismiss() {
        sessionStorage.setItem(DISMISS_KEY, '1');
        setDismissed(true);
    }

    async function handleResend() {
        if (inFlight.current) return;
        inFlight.current = true;
        setSending(true);
        setError('');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const response = await fetch('/api/proxy/auth/resend-verification', {
                method: 'POST',
                signal: controller.signal,
            });
            if (!response.ok) {
                if (response.status === 401) setError('Please sign in again, then retry.');
                else if (response.status === 429) setError('Too many requests. Please wait before trying again.');
                else setError('We could not send the email right now. Please try again.');
                return;
            }
            setSent(true);
        } catch {
            setError(controller.signal.aborted
                ? 'The request timed out. Please try again.'
                : 'You appear to be offline. Check your connection and retry.');
        } finally {
            clearTimeout(timeout);
            inFlight.current = false;
            setSending(false);
        }
    }

    if (dismissed || verified === true || (verified === null && !lookupError)) return null;

    return (
        <div className="mx-4 mt-4 flex flex-wrap items-center gap-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-3 text-sm text-amber-300">
            <span className="material-symbols-outlined text-base flex-shrink-0">mark_email_read</span>
            <span className="flex-1">
                {verified === false
                    ? 'Please verify your email address to unlock all features.'
                    : lookupError}
            </span>

            <span role="status" aria-live="polite" className="sr-only">
                {checking ? 'Checking verification status…' : sending ? 'Sending verification email…' : sent ? 'Verification email sent.' : error || lookupError}
            </span>
            {verified === null ? (
                <button onClick={checkVerification} disabled={checking} className="font-semibold underline disabled:opacity-50">
                    Retry
                </button>
            ) : <>
            {error && <span role="alert" className="text-xs text-red-300">{error}</span>}
            {sent ? (
                    <span className="flex items-center gap-1 text-primary text-xs font-medium">
                        <span className="material-symbols-outlined text-sm text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                        Sent!
                    </span>
            ) : (
                <button
                    onClick={handleResend}
                    disabled={sending}
                    className="flex items-center gap-1 text-amber-300 hover:text-amber-200 font-semibold underline underline-offset-2 disabled:opacity-50 whitespace-nowrap"
                >
                    {sending && <span aria-hidden="true" className="material-symbols-outlined text-xs animate-spin">progress_activity</span>}
                    Resend email
                </button>
            )}
            </>}

            <button
                onClick={handleDismiss}
                aria-label="Dismiss"
                className="text-on-surface-variant/50 hover:text-on-surface-variant transition-colors ml-1"
            >
                <span className="material-symbols-outlined text-base text-on-surface-variant/50 hover:text-on-surface-variant transition-colors ml-1">close</span>
            </button>
        </div>
    );
}
