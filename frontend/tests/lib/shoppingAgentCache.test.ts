import { beforeEach, describe, expect, it } from 'vitest';
import type { CuratedOutfit } from '../../src/components/OutfitDisplay';
import {
    LEGACY_SHOPPING_CACHE_KEY,
    normalizePalette,
    readShoppingAgentCache,
    removeLegacyShoppingCache,
    SHOPPING_CACHE_MAX_AGE_MS,
    shoppingCacheKey,
    writeShoppingAgentCache,
} from '../../src/lib/shoppingAgentCache';

const NOW = 2_000_000_000_000;

function outfit(lookName = 'Verified Look'): CuratedOutfit {
    const product = {
        name: 'Example product',
        price: '$10',
        image_url: 'https://example.com/product.jpg',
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

describe('shopping agent cache', () => {
    beforeEach(() => {
        sessionStorage.clear();
    });

    it('normalizes casing, whitespace, and three-digit colors', () => {
        expect(normalizePalette(' #AABBCC, #def,not-a-color ')).toEqual(['#aabbcc', '#ddeeff']);
    });

    it('restores a matching account, palette, and gender', () => {
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'female',
        }, outfit(), NOW);

        const cached = readShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'female',
        }, NOW + 1);

        expect(cached?.outfit.look_name).toBe('Verified Look');
    });

    it('invalidates a palette mismatch', () => {
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'male',
        }, outfit(), NOW);

        expect(readShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#ddeeff'],
            gender: 'male',
        }, NOW)).toBeNull();
        expect(sessionStorage.getItem(shoppingCacheKey('account-1'))).toBeNull();
    });

    it('invalidates a gender mismatch', () => {
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'female',
        }, outfit(), NOW);

        expect(readShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'male',
        }, NOW)).toBeNull();
    });

    it('invalidates an expired entry', () => {
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'male',
        }, outfit(), NOW);

        expect(readShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
        }, NOW + SHOPPING_CACHE_MAX_AGE_MS + 1)).toBeNull();
    });

    it('invalidates malformed JSON and schema-version mismatches', () => {
        const key = shoppingCacheKey('account-1');
        sessionStorage.setItem(key, '{bad json');
        expect(readShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
        }, NOW)).toBeNull();

        sessionStorage.setItem(key, JSON.stringify({
            version: 999,
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'male',
            outfit: outfit(),
            createdAt: NOW,
        }));
        expect(readShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
        }, NOW)).toBeNull();
    });

    it('namespaces entries so another account cannot read them', () => {
        writeShoppingAgentCache(sessionStorage, {
            accountId: 'account-1',
            palette: ['#aabbcc'],
            gender: 'male',
        }, outfit('Account One Look'), NOW);

        expect(readShoppingAgentCache(sessionStorage, {
            accountId: 'account-2',
            palette: ['#aabbcc'],
        }, NOW)).toBeNull();
        expect(sessionStorage.getItem(shoppingCacheKey('account-1'))).not.toBeNull();
    });

    it('removes the unscoped legacy cache entry', () => {
        sessionStorage.setItem(LEGACY_SHOPPING_CACHE_KEY, JSON.stringify(outfit('Legacy')));

        removeLegacyShoppingCache(sessionStorage);

        expect(sessionStorage.getItem(LEGACY_SHOPPING_CACHE_KEY)).toBeNull();
    });
});
