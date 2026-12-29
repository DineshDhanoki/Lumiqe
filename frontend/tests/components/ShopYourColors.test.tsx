import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ShopYourColors from '../../src/components/ShopYourColors';

const fetchMock = vi.fn();
const palette = ['#aabbcc'];
const product = (id: string, isLocked = false) => ({
    id, name: `Product ${id}`, brand: 'Example', price: '$10',
    image_url: '/product.jpg', match_score: 80,
    purchase_link: 'https://example.com/product', is_locked: isLocked,
});

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

function renderShop() {
    return render(<ShopYourColors season="Autumn" palette={palette} />);
}

describe('Shop Your Colors products response', () => {
    it('renders at most three unlocked products from the envelope', async () => {
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({
            products: [product('1'), product('2', true), product('3'), product('4'), product('5')], total: 5,
        }) });
        renderShop();
        expect(await screen.findByText('Product 1')).toBeInTheDocument();
        expect(screen.getByText('Product 3')).toBeInTheDocument();
        expect(screen.getByText('Product 4')).toBeInTheDocument();
        expect(screen.queryByText('Product 2')).not.toBeInTheDocument();
        expect(screen.queryByText('Product 5')).not.toBeInTheDocument();
    });

    it('shows the empty state only for an empty product list', async () => {
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ products: [], total: 0 }) });
        renderShop();
        expect(await screen.findByText('Products coming soon for your season')).toBeInTheDocument();
    });

    it('distinguishes locked products from an empty catalog', async () => {
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ products: [product('1', true)], total: 1 }) });
        renderShop();
        expect(await screen.findByText('These matches are currently locked.')).toBeInTheDocument();
        expect(screen.queryByText('Products coming soon for your season')).not.toBeInTheDocument();
    });

    it('shows a retryable error for malformed data', async () => {
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ products: [product('1')] }) });
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ products: [product('2')], total: 1 }) });
        renderShop();
        expect(await screen.findByRole('alert')).toHaveTextContent('invalid product data');
        await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
        expect(await screen.findByText('Product 2')).toBeInTheDocument();
    });

    it('does not label an inconsistent nonempty catalog as coming soon', async () => {
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ products: [], total: 2 }) });
        renderShop();
        expect(await screen.findByRole('alert')).toHaveTextContent('invalid product data');
        expect(screen.queryByText('Products coming soon for your season')).not.toBeInTheDocument();
    });

    it('shows a retryable error for a non-2xx response', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 503 });
        renderShop();
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not load products');
        expect(screen.queryByText('Products coming soon for your season')).not.toBeInTheDocument();
    });

    it('shows a transport error when the request fails', async () => {
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
        renderShop();
        expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    });
});
