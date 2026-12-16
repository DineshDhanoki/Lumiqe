import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const feedContext = vi.hoisted(() => ({
    palette: '#AABBCC,#DDEEFF',
    premium: false,
    season: 'Deep Autumn',
}));

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams({
        palette: feedContext.palette,
        season: feedContext.season,
    }),
}));

vi.mock('next-auth/react', () => ({
    useSession: () => ({ data: { isPremium: feedContext.premium }, status: 'authenticated' }),
}));

vi.mock('@/lib/hooks/useTranslation', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/components/layout/AppLayout', () => ({
    default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/VibeSelector', () => ({
    default: ({ onSelectVibe }: { onSelectVibe: (vibe: string) => void }) => (
        <div>
            <button onClick={() => onSelectVibe('Casual')}>Casual vibe</button>
            <button onClick={() => onSelectVibe('Evening')}>Evening vibe</button>
        </div>
    ),
}));

vi.mock('@/components/SubscriptionModal', () => ({
    default: () => null,
}));

vi.mock('@/components/ProductCard', () => ({
    default: ({ product }: { product: { name: string } }) => <div>{product.name}</div>,
}));

import FeedPage from '../../../src/app/feed/page';

function product(id: string, name: string) {
    return {
        id,
        name,
        brand: 'Example',
        price: '$10',
        image_url: '',
        match_score: 0.8,
        purchase_link: `https://example.com/${id}`,
    };
}

function response(status: number, data: unknown): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: vi.fn().mockResolvedValue(data),
    } as unknown as Response;
}

describe('FeedPage request states', () => {
    const fetchMock = vi.fn<typeof fetch>();

    beforeEach(() => {
        vi.clearAllMocks();
        feedContext.palette = '#AABBCC,#DDEEFF';
        feedContext.premium = false;
        feedContext.season = 'Deep Autumn';
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    it('does not fetch a default gender before the user chooses one', () => {
        render(<FeedPage />);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: "Men's" })).toBeInTheDocument();
    });

    it('shows an HTTP error and retries the current request successfully', async () => {
        const user = userEvent.setup();
        fetchMock
            .mockResolvedValueOnce(response(503, { detail: 'Catalogue maintenance' }))
            .mockResolvedValueOnce(response(200, { products: [product('coat', 'Amber Coat')] }));

        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));

        expect(await screen.findByRole('alert')).toHaveTextContent('Catalogue maintenance');
        await user.click(screen.getByRole('button', { name: 'Retry' }));

        expect(await screen.findByText('Amber Coat')).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        const retryUrl = new URL(String(fetchMock.mock.calls[1][0]));
        expect(retryUrl.searchParams.get('gender')).toBe('male');
        expect(retryUrl.searchParams.get('season')).toBe('Deep Autumn');
        expect(retryUrl.searchParams.get('vibe')).toBe('Casual');
        expect(retryUrl.searchParams.get('palette')).toBe('#AABBCC,#DDEEFF');
    });

    it('distinguishes invalid JSON and network failures from an empty catalogue', async () => {
        const user = userEvent.setup();
        fetchMock.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: vi.fn().mockRejectedValue(new Error('invalid JSON')),
        } as unknown as Response);

        const { unmount } = render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));
        expect(await screen.findByRole('alert')).toHaveTextContent('unreadable data');

        unmount();
        fetchMock.mockReset();
        fetchMock.mockRejectedValueOnce(new Error('network unavailable'));
        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
        expect(screen.queryByText('curatingCatalog')).not.toBeInTheDocument();
    });

    it('renders a true successful empty response as the empty state', async () => {
        const user = userEvent.setup();
        fetchMock.mockResolvedValueOnce(response(200, { products: [] }));

        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Women's" }));

        expect(await screen.findByText('curatingCatalog')).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('keeps the placeholder response distinct from a true empty response', async () => {
        const user = userEvent.setup();
        fetchMock.mockResolvedValueOnce(response(200, { products: [], is_placeholder: true }));

        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));

        expect(await screen.findByText('thisUnlocksWithPremium')).toBeInTheDocument();
        expect(screen.queryByText('curatingCatalog')).not.toBeInTheDocument();
    });

    it('ignores an older response after the gender changes', async () => {
        const user = userEvent.setup();
        let resolveMale!: (value: Response) => void;
        let resolveFemale!: (value: Response) => void;
        fetchMock
            .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveMale = resolve; }))
            .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveFemale = resolve; }));

        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));
        expect(await screen.findByRole('status', { name: 'Loading products' })).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: "Women's" }));
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

        await act(async () => {
            resolveFemale(response(200, { products: [product('dress', 'Current Dress')] }));
        });
        expect(await screen.findByText('Current Dress')).toBeInTheDocument();

        await act(async () => {
            resolveMale(response(200, { products: [product('shirt', 'Stale Shirt')] }));
        });
        expect(screen.queryByText('Stale Shirt')).not.toBeInTheDocument();
        expect(screen.getByText('Current Dress')).toBeInTheDocument();
    });
});
