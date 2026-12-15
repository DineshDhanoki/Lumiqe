import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImgHTMLAttributes, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-auth/react', () => ({
    useSession: () => ({ data: { user: { name: 'Wishlist Tester' } }, status: 'authenticated' }),
}));

vi.mock('@/components/layout/AppLayout', () => ({
    default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/ui/Skeleton', () => ({
    SkeletonShoppingGrid: () => <div role="status">Loading wishlist</div>,
}));

vi.mock('next/image', () => ({
    default: ({ fill: _fill, ...props }: ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => (
        // The production component is covered elsewhere; this test exercises wishlist state.
        // eslint-disable-next-line @next/next/no-img-element
        <img {...props} alt={props.alt ?? ''} />
    ),
}));

import WishlistPage from '../../../src/app/wishlist/page';

const item = {
    id: 'wish-1',
    product_id: 'product-1',
    name: 'Amber Coat',
    brand: 'Example Brand',
    price: '$120',
    image_url: '',
    match_score: 0.92,
    purchase_link: 'https://example.com/amber-coat',
};

function response(status: number, data?: unknown): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: vi.fn().mockResolvedValue(data),
    } as unknown as Response;
}

describe('WishlistPage error and mutation states', () => {
    const fetchMock = vi.fn<typeof fetch>();

    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal('fetch', fetchMock);
    });

    it('shows the empty state only after a successful empty response', async () => {
        fetchMock.mockResolvedValueOnce(response(200, []));

        render(<WishlistPage />);

        expect(await screen.findByText('No saved items yet')).toBeInTheDocument();
        expect(screen.queryByText('Wishlist unavailable')).not.toBeInTheDocument();
    });

    it('shows a load error and retries the current wishlist request', async () => {
        const user = userEvent.setup();
        fetchMock
            .mockResolvedValueOnce(response(500))
            .mockResolvedValueOnce(response(200, [item]));

        render(<WishlistPage />);

        expect(await screen.findByRole('alert')).toHaveTextContent('Wishlist unavailable');
        expect(screen.queryByText('No saved items yet')).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Retry' }));

        expect(await screen.findByText(item.name)).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock).toHaveBeenLastCalledWith('/api/proxy/wishlist');
    });

    it('removes an item only after a successful delete response', async () => {
        const user = userEvent.setup();
        fetchMock
            .mockResolvedValueOnce(response(200, [item]))
            .mockResolvedValueOnce(response(204));

        render(<WishlistPage />);

        await user.click(await screen.findByRole('button', { name: `Remove ${item.name} from wishlist` }));

        expect(await screen.findByText('No saved items yet')).toBeInTheDocument();
        expect(fetchMock).toHaveBeenLastCalledWith('/api/proxy/wishlist/wish-1', { method: 'DELETE' });
    });

    it('keeps the item visible and announces a non-2xx delete failure', async () => {
        const user = userEvent.setup();
        fetchMock
            .mockResolvedValueOnce(response(200, [item]))
            .mockResolvedValueOnce(response(500));

        render(<WishlistPage />);

        await user.click(await screen.findByRole('button', { name: `Remove ${item.name} from wishlist` }));

        expect(await screen.findByRole('alert')).toHaveTextContent('Could not remove this item');
        expect(screen.getByText(item.name)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: `Remove ${item.name} from wishlist` })).toBeEnabled();
    });

    it('keeps the item visible and announces a network delete failure', async () => {
        const user = userEvent.setup();
        fetchMock
            .mockResolvedValueOnce(response(200, [item]))
            .mockRejectedValueOnce(new Error('network unavailable'));

        render(<WishlistPage />);

        await user.click(await screen.findByRole('button', { name: `Remove ${item.name} from wishlist` }));

        expect(await screen.findByRole('alert')).toHaveTextContent('still in your wishlist');
        expect(screen.getByText(item.name)).toBeInTheDocument();
    });

    it('disables a pending delete so it cannot be submitted twice', async () => {
        const user = userEvent.setup();
        let resolveDelete!: (value: Response) => void;
        fetchMock
            .mockResolvedValueOnce(response(200, [item]))
            .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveDelete = resolve; }));

        render(<WishlistPage />);

        await user.click(await screen.findByRole('button', { name: `Remove ${item.name} from wishlist` }));

        const pendingButton = screen.getByRole('button', { name: `Removing ${item.name} from wishlist` });
        expect(pendingButton).toBeDisabled();
        await user.click(pendingButton);
        expect(fetchMock).toHaveBeenCalledTimes(2);

        await act(async () => { resolveDelete(response(204)); });
        await waitFor(() => expect(screen.getByText('No saved items yet')).toBeInTheDocument());
    });
});
