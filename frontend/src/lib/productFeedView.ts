import type { Product } from '@/lib/productFeed';

export const PRODUCT_SORTS = ['recommended', 'match-desc', 'price-asc', 'price-desc'] as const;
export const MATCH_THRESHOLDS = [0, 50, 70, 90] as const;

export type ProductSort = typeof PRODUCT_SORTS[number];
export type MatchThreshold = typeof MATCH_THRESHOLDS[number];

interface ComparablePrice {
    currency: string;
    amount: number;
}

const CURRENCY_TOKENS: Record<string, string> = {
    '₹': 'INR',
    '$': 'USD',
    '€': 'EUR',
    '£': 'GBP',
    INR: 'INR',
    USD: 'USD',
    EUR: 'EUR',
    GBP: 'GBP',
};

function comparablePrice(product: Product): ComparablePrice | null {
    if (
        typeof product.price_cents === 'number'
        && Number.isFinite(product.price_cents)
        && product.price_cents >= 0
        && product.currency?.trim()
    ) {
        return {
            amount: product.price_cents / 100,
            currency: product.currency.trim().toUpperCase(),
        };
    }

    const match = product.price.trim().match(/^(₹|\$|€|£|INR|USD|EUR|GBP)\s*([0-9]+(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)$/i);
    if (!match) return null;

    const amount = Number(match[2].replaceAll(',', ''));
    const currency = CURRENCY_TOKENS[match[1].toUpperCase()] ?? CURRENCY_TOKENS[match[1]];
    return Number.isFinite(amount) && currency ? { amount, currency } : null;
}

export function productSortFromParam(value: string | null): ProductSort {
    return PRODUCT_SORTS.includes(value as ProductSort) ? value as ProductSort : 'recommended';
}

export function matchThresholdFromParam(value: string | null): MatchThreshold {
    const parsed = Number(value);
    return MATCH_THRESHOLDS.includes(parsed as MatchThreshold) ? parsed as MatchThreshold : 0;
}

export function canSortProductsByPrice(products: Product[]): boolean {
    if (products.length === 0) return false;
    const prices = products.map(comparablePrice);
    if (prices.some((price) => price === null)) return false;
    return new Set(prices.map((price) => price?.currency)).size === 1;
}

export function applyProductFeedView(
    products: Product[],
    sort: ProductSort,
    minimumMatch: MatchThreshold,
): Product[] {
    const indexed = products
        .map((product, index) => ({ product, index }))
        .filter(({ product }) => product.match_score >= minimumMatch);

    if (sort === 'recommended') return indexed.map(({ product }) => product);

    if (sort === 'match-desc') {
        return indexed
            .sort((left, right) => right.product.match_score - left.product.match_score || left.index - right.index)
            .map(({ product }) => product);
    }

    if (!canSortProductsByPrice(indexed.map(({ product }) => product))) {
        return indexed.map(({ product }) => product);
    }

    const direction = sort === 'price-asc' ? 1 : -1;
    return indexed
        .sort((left, right) => {
            const leftPrice = comparablePrice(left.product)?.amount ?? 0;
            const rightPrice = comparablePrice(right.product)?.amount ?? 0;
            return (leftPrice - rightPrice) * direction || left.index - right.index;
        })
        .map(({ product }) => product);
}
