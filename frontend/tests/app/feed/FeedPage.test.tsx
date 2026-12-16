import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const feedContext = vi.hoisted(() => ({
    minimumMatch: null as string | null,
    palette: '#AABBCC,#DDEEFF',
    premium: false,
    season: 'Deep Autumn',
    sort: null as string | null,
}));
const routerPush = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
    usePathname: () => '/feed',
    useRouter: () => ({ push: routerPush }),
    useSearchParams: () => {
        const params = new URLSearchParams({
            palette: feedContext.palette,
            season: feedContext.season,
        });
        if (feedContext.sort) params.set('sort', feedContext.sort);
        if (feedContext.minimumMatch) params.set('minMatch', feedContext.minimumMatch);
        return params;
    },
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
    default: ({ product }: { product: { name: string } }) => <div data-testid="product-card">{product.name}</div>,
}));

import FeedPage from '../../../src/app/feed/page';

function product(id: string, name: string, overrides: Record<string, unknown> = {}) {
    return {
        id,
        name,
        brand: 'Example',
        price: '$10',
        image_url: '',
        match_score: 0.8,
        purchase_link: `https://example.com/${id}`,
        ...overrides,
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
        feedContext.minimumMatch = null;
        feedContext.premium = false;
        feedContext.season = 'Deep Autumn';
        feedContext.sort = null;
        routerPush.mockImplementation((href: string) => {
            const url = new URL(href, 'http://localhost');
            feedContext.sort = url.searchParams.get('sort');
            feedContext.minimumMatch = url.searchParams.get('minMatch');
        });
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

describe('FeedPage product filters', () => {
    const fetchMock = vi.fn<typeof fetch>();

    beforeEach(() => {
        vi.clearAllMocks();
        feedContext.minimumMatch = null;
        feedContext.palette = '#AABBCC,#DDEEFF';
        feedContext.premium = false;
        feedContext.season = 'Deep Autumn';
        feedContext.sort = null;
        routerPush.mockImplementation((href: string) => {
            const url = new URL(href, 'http://localhost');
            feedContext.sort = url.searchParams.get('sort');
            feedContext.minimumMatch = url.searchParams.get('minMatch');
        });
        vi.stubGlobal('fetch', fetchMock);
    });

    it('opens from the keyboard and Escape closes it with focus restored', async () => {
        const user = userEvent.setup();
        fetchMock.mockResolvedValueOnce(response(200, { products: [] }));
        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));

        const trigger = screen.getByRole('button', { name: 'Product filters' });
        trigger.focus();
        await user.keyboard('{Enter}');
        expect(screen.getByRole('dialog', { name: 'Sort & filter' })).toBeInTheDocument();
        expect(trigger).toHaveAttribute('aria-expanded', 'true');

        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog', { name: 'Sort & filter' })).not.toBeInTheDocument();
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(trigger).toHaveFocus();
    });

    it('restores sort and minimum-match state from the URL', async () => {
        const user = userEvent.setup();
        feedContext.sort = 'match-desc';
        feedContext.minimumMatch = '70';
        fetchMock.mockResolvedValueOnce(response(200, {
            products: [
                product('low', 'Low Match', { match_score: 60 }),
                product('high', 'High Match', { match_score: 95 }),
                product('mid', 'Middle Match', { match_score: 80 }),
            ],
        }));

        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));
        await screen.findByText('High Match');

        expect(screen.getAllByTestId('product-card').map((card) => card.textContent)).toEqual([
            'High Match',
            'Middle Match',
        ]);
        const trigger = screen.getByRole('button', { name: 'Product filters, 2 active' });
        await user.click(trigger);
        expect(screen.getByRole('radio', { name: 'Best match first' })).toBeChecked();
        expect(screen.getByRole('radio', { name: '70% or better' })).toBeChecked();
    });

    it('sorts by comparable prices and preserves existing URL context', async () => {
        const user = userEvent.setup();
        fetchMock.mockResolvedValueOnce(response(200, {
            products: [
                product('coat', 'Expensive Coat', { price: '₹4,999', price_cents: 499900, currency: 'INR' }),
                product('shirt', 'Affordable Shirt', { price: '₹999', price_cents: 99900, currency: 'INR' }),
            ],
        }));

        const view = render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));
        await screen.findByText('Expensive Coat');
        await user.click(screen.getByRole('button', { name: 'Product filters' }));
        await user.click(screen.getByRole('radio', { name: 'Price: low to high' }));

        expect(routerPush).toHaveBeenCalledOnce();
        const destination = String(routerPush.mock.calls[0][0]);
        const url = new URL(destination, 'http://localhost');
        expect(url.pathname).toBe('/feed');
        expect(url.searchParams.get('season')).toBe('Deep Autumn');
        expect(url.searchParams.get('palette')).toBe('#AABBCC,#DDEEFF');
        expect(url.searchParams.get('sort')).toBe('price-asc');
        view.rerender(<FeedPage />);
        expect(screen.getAllByTestId('product-card').map((card) => card.textContent)).toEqual([
            'Affordable Shirt',
            'Expensive Coat',
        ]);
    });

    it('disables unsafe cross-currency price sorting and can reset active filters', async () => {
        const user = userEvent.setup();
        feedContext.sort = 'match-desc';
        feedContext.minimumMatch = '50';
        fetchMock.mockResolvedValueOnce(response(200, {
            products: [
                product('inr', 'Rupee Product', { price: '₹999', match_score: 80 }),
                product('usd', 'Dollar Product', { price: '$20', match_score: 75 }),
            ],
        }));

        render(<FeedPage />);
        await user.click(screen.getByRole('button', { name: "Men's" }));
        await screen.findByText('Rupee Product');
        await user.click(screen.getByRole('button', { name: 'Product filters, 2 active' }));

        expect(screen.getByRole('radio', { name: 'Price: low to high' })).toBeDisabled();
        expect(screen.getByText(/different currencies/i)).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Reset filters' }));
        const resetUrl = new URL(String(routerPush.mock.calls.at(-1)?.[0]), 'http://localhost');
        expect(resetUrl.searchParams.has('sort')).toBe(false);
        expect(resetUrl.searchParams.has('minMatch')).toBe(false);
        expect(resetUrl.searchParams.get('season')).toBe('Deep Autumn');
    });
});
