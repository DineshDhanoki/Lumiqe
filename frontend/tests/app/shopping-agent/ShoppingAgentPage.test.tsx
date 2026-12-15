import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CuratedOutfit } from '../../../src/components/OutfitDisplay';

const testContext = vi.hoisted(() => ({
    accountId: 'account-1',
    paletteParam: '#AABBCC,#DDEEFF',
}));

const mockApiFetch = vi.hoisted(() => vi.fn());

vi.mock('next-auth/react', () => ({
    useSession: () => ({
        data: { user: { id: testContext.accountId, name: 'Cache Tester' } },
        status: 'authenticated',
    }),
}));

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams({ palette: testContext.paletteParam }),
}));

vi.mock('@/lib/api', () => ({
    apiFetch: mockApiFetch,
}));

vi.mock('@/components/OutfitDisplay', () => ({
    default: ({ outfit }: { outfit: CuratedOutfit }) => <div>{outfit.look_name}</div>,
}));

vi.mock('@/components/layout/AppLayout', () => ({
    default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

import ShoppingAgentPage from '../../../src/app/shopping-agent/page';
import {
    normalizePalette,
    readShoppingAgentCache,
    shoppingCacheKey,
    writeShoppingAgentCache,
} from '../../../src/lib/shoppingAgentCache';

function outfit(lookName: string): CuratedOutfit {
    const product = {
        name: 'Example product',
        price: '$10',
        image_url: '',
        product_url: 'https://example.com/product',
    };
    return {
        look_name: lookName,
        upper: product,
        layering: product,
        lower: product,
        shoes: product,
        watch: product,
        bag: product,
        eyewear: product,
        jewelry: product,
    };
}

function response(data: unknown): Response {
    return {
        ok: true,
        json: vi.fn().mockResolvedValue(data),
    } as unknown as Response;
}

describe('ShoppingAgentContent cache lifecycle', () => {
    beforeEach(() => {
        sessionStorage.clear();
        testContext.accountId = 'account-1';
        testContext.paletteParam = '#AABBCC,#DDEEFF';
        mockApiFetch.mockReset();
    });

    it('restores the cached gender together with a matching outfit', async () => {
        const user = userEvent.setup();
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: normalizePalette(testContext.paletteParam),
            gender: 'female',
        }, outfit('Cached Look'));

        render(<ShoppingAgentPage />);

        expect(await screen.findByText('Cached Look')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /Change preferences/i }));
        expect(screen.getByRole('button', { name: "Women's" })).toHaveAttribute('aria-pressed', 'true');
    });

    it('does not restore an outfit from another palette', async () => {
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#111111'],
            gender: 'male',
        }, outfit('Wrong Palette'));

        render(<ShoppingAgentPage />);

        expect(await screen.findByRole('button', { name: /Generate Ensemble/i })).toBeInTheDocument();
        expect(screen.queryByText('Wrong Palette')).not.toBeInTheDocument();
        expect(sessionStorage.getItem(shoppingCacheKey('account-1'))).toBeNull();
    });

    it('clears a restored outfit when the selected gender changes', async () => {
        const user = userEvent.setup();
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: normalizePalette(testContext.paletteParam),
            gender: 'female',
        }, outfit('Women Look'));

        render(<ShoppingAgentPage />);
        expect(await screen.findByText('Women Look')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /Change preferences/i }));
        await user.click(screen.getByRole('button', { name: "Men's" }));

        expect(screen.queryByText('Women Look')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Generate Ensemble/i })).toBeInTheDocument();
        expect(sessionStorage.getItem(shoppingCacheKey('account-1'))).toBeNull();
    });

    it('switches to the new account namespace without showing the previous account outfit', async () => {
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: normalizePalette(testContext.paletteParam),
            gender: 'male',
        }, outfit('Account One Look'));
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-2',
            palette: normalizePalette(testContext.paletteParam),
            gender: 'female',
        }, outfit('Account Two Look'));

        const { rerender } = render(<ShoppingAgentPage />);
        expect(await screen.findByText('Account One Look')).toBeInTheDocument();

        testContext.accountId = 'account-2';
        rerender(<ShoppingAgentPage />);

        expect(screen.queryByText('Account One Look')).not.toBeInTheDocument();
        expect(await screen.findByText('Account Two Look')).toBeInTheDocument();
    });

    it('writes generated outfits with the current cache context', async () => {
        const user = userEvent.setup();
        mockApiFetch.mockResolvedValueOnce(response(outfit('Generated Look')));
        render(<ShoppingAgentPage />);

        await user.click(await screen.findByRole('button', { name: /Generate Ensemble/i }));
        expect(await screen.findByText('Generated Look')).toBeInTheDocument();

        await waitFor(() => {
            const cached = readShoppingAgentCache(sessionStorage, {
                accountId: 'account-1',
                palette: normalizePalette(testContext.paletteParam),
                gender: 'male',
            });
            expect(cached?.outfit.look_name).toBe('Generated Look');
        });
    });
});
