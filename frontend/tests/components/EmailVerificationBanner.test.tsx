import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import userEvent from '@testing-library/user-event';
import EmailVerificationBanner from '../../src/components/dashboard/EmailVerificationBanner';

const fetchMock = vi.fn();

beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ email_verified: false }) });
});

afterEach(() => vi.unstubAllGlobals());

async function resend() {
    render(<EmailVerificationBanner />);
    const button = await screen.findByRole('button', { name: 'Resend email' });
    await userEvent.setup().click(button);
}

describe('verification email resend', () => {
    it.each([
        [401, 'Please sign in again'],
        [500, 'Could not check your email verification status'],
    ])('offers a retry when the initial lookup returns %i', async (status, message) => {
        fetchMock.mockReset();
        fetchMock.mockResolvedValueOnce({ ok: false, status });
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ email_verified: false }) });
        render(<EmailVerificationBanner />);
        expect(await screen.findByRole('status')).toHaveTextContent(message);
        expect(screen.queryByRole('button', { name: 'Resend email' })).not.toBeInTheDocument();
        await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
        expect(await screen.findByRole('button', { name: 'Resend email' })).toBeInTheDocument();
    });

    it('does not silently treat malformed verification data as verified', async () => {
        fetchMock.mockReset();
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
        render(<EmailVerificationBanner />);
        expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });

    it('claims success only after a successful response', async () => {
        fetchMock.mockResolvedValueOnce({ ok: true, status: 200 });
        await resend();
        expect(await screen.findByText('Sent!')).toBeInTheDocument();
    });

    it.each([
        [401, 'Please sign in again, then retry.'],
        [429, 'Too many requests. Please wait before trying again.'],
        [500, 'We could not send the email right now. Please try again.'],
    ])('keeps resend available after HTTP %i', async (status, message) => {
        fetchMock.mockResolvedValueOnce({ ok: false, status });
        await resend();
        expect(await screen.findByRole('alert')).toHaveTextContent(message);
        expect(screen.queryByText('Sent!')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Resend email' })).toBeEnabled();
    });

    it('shows a recoverable offline error', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        await resend();
        expect(await screen.findByRole('alert')).toHaveTextContent('You appear to be offline.');
        expect(screen.getByRole('button', { name: 'Resend email' })).toBeEnabled();
    });

    it('prevents duplicate requests while one is pending', async () => {
        let resolve!: (value: unknown) => void;
        fetchMock.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
        await resend();
        expect(screen.getByRole('button', { name: 'Resend email' })).toBeDisabled();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        resolve({ ok: true, status: 200 });
        await waitFor(() => expect(screen.getByText('Sent!')).toBeInTheDocument());
    });

    it('reports a timeout and lets the user retry', async () => {
        fetchMock.mockImplementationOnce((_url: string, options: { signal: AbortSignal }) =>
            new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted')))));
        render(<EmailVerificationBanner />);
        const button = await screen.findByRole('button', { name: 'Resend email' });
        vi.useFakeTimers();
        try {
            fireEvent.click(button);
            await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
            expect(screen.getByRole('alert')).toHaveTextContent('The request timed out.');
            expect(screen.getByRole('button', { name: 'Resend email' })).toBeEnabled();
        } finally {
            vi.useRealTimers();
        }
    });
});
