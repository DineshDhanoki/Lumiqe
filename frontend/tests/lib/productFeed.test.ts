import { describe, expect, it } from 'vitest';
import type { Product } from '../../src/lib/productFeed';
import {
    parseProductFeedPayload,
    productFeedHttpError,
} from '../../src/lib/productFeed';

function product(id: string, matchScore: number, imageUrl = ''): Product {
    return {
        id,
        name: `Product ${id}`,
        brand: 'Example',
        price: '$10',
        image_url: imageUrl,
        match_score: matchScore,
        purchase_link: `https://example.com/${id}`,
    };
}

describe('product feed response helpers', () => {
    it('sorts a copy by supported image domain and then match score', () => {
        const source = [
            product('fallback-high', 0.99, 'https://other.example/high.jpg'),
            product('working-low', 0.4, 'https://assets.myntassets.com/low.jpg'),
            product('working-high', 0.8, 'https://assets.myntassets.com/high.jpg'),
        ];

        const parsed = parseProductFeedPayload({ products: source });

        expect(parsed?.products.map(({ id }) => id)).toEqual([
            'working-high',
            'working-low',
            'fallback-high',
        ]);
        expect(source.map(({ id }) => id)).toEqual([
            'fallback-high',
            'working-low',
            'working-high',
        ]);
    });

    it('rejects missing or malformed product arrays', () => {
        expect(parseProductFeedPayload({})).toBeNull();
        expect(parseProductFeedPayload({ products: [{ id: 'incomplete' }] })).toBeNull();
    });

    it('extracts and normalizes a bounded backend error message', async () => {
        const response = {
            status: 503,
            json: async () => ({ detail: { message: '  Catalogue\nmaintenance  ' } }),
        } as Response;

        await expect(productFeedHttpError(response)).resolves.toBe('Catalogue maintenance');
    });

    it('uses an HTTP fallback when the error body is unreadable', async () => {
        const response = {
            status: 502,
            json: async () => { throw new Error('invalid JSON'); },
        } as unknown as Response;

        await expect(productFeedHttpError(response)).resolves.toBe(
            'The catalogue request failed (502). Please try again.',
        );
    });
});
