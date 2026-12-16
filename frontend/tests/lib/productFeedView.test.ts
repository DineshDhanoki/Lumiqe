import { describe, expect, it } from 'vitest';

import type { Product } from '../../src/lib/productFeed';
import {
    applyProductFeedView,
    canSortProductsByPrice,
    matchThresholdFromParam,
    productSortFromParam,
} from '../../src/lib/productFeedView';

function product(id: string, overrides: Partial<Product> = {}): Product {
    return {
        id,
        name: id,
        brand: 'Example',
        price: '₹1,000',
        image_url: '',
        match_score: 50,
        purchase_link: '',
        ...overrides,
    };
}

describe('product feed view', () => {
    it('accepts only supported URL values', () => {
        expect(productSortFromParam('price-desc')).toBe('price-desc');
        expect(productSortFromParam('newest')).toBe('recommended');
        expect(matchThresholdFromParam('70')).toBe(70);
        expect(matchThresholdFromParam('71')).toBe(0);
    });

    it('filters and stably sorts without mutating the source array', () => {
        const source = [
            product('first-tie', { match_score: 80 }),
            product('below', { match_score: 40 }),
            product('second-tie', { match_score: 80 }),
            product('highest', { match_score: 95 }),
        ];

        const result = applyProductFeedView(source, 'match-desc', 50);

        expect(result.map(({ id }) => id)).toEqual(['highest', 'first-tie', 'second-tie']);
        expect(source.map(({ id }) => id)).toEqual(['first-tie', 'below', 'second-tie', 'highest']);
    });

    it('sorts normalized and safely formatted single-currency prices', () => {
        const normalized = [
            product('expensive', { price_cents: 250000, currency: 'INR' }),
            product('affordable', { price_cents: 50000, currency: 'INR' }),
        ];
        const formatted = [
            product('expensive', { price: '₹12,999' }),
            product('affordable', { price: '₹599' }),
        ];

        expect(canSortProductsByPrice(normalized)).toBe(true);
        expect(applyProductFeedView(normalized, 'price-asc', 0).map(({ id }) => id))
            .toEqual(['affordable', 'expensive']);
        expect(canSortProductsByPrice(formatted)).toBe(true);
        expect(applyProductFeedView(formatted, 'price-desc', 0).map(({ id }) => id))
            .toEqual(['expensive', 'affordable']);

        const mixedRepresentations = [
            product('five-rupees', { price: '₹5', price_cents: 500, currency: 'INR' }),
            product('four-rupees', { price: '₹4' }),
        ];
        expect(applyProductFeedView(mixedRepresentations, 'price-asc', 0).map(({ id }) => id))
            .toEqual(['four-rupees', 'five-rupees']);
    });

    it('refuses to compare missing, ambiguous, or mixed-currency prices', () => {
        const mixed = [
            product('rupees', { price: '₹999' }),
            product('dollars', { price: '$20' }),
        ];
        const ambiguous = [
            product('range', { price: '₹500–₹900' }),
            product('plain', { price: '500' }),
        ];

        expect(canSortProductsByPrice(mixed)).toBe(false);
        expect(canSortProductsByPrice(ambiguous)).toBe(false);
        expect(applyProductFeedView(mixed, 'price-asc', 0).map(({ id }) => id))
            .toEqual(['rupees', 'dollars']);
    });
});
