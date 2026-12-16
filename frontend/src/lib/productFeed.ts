export interface Product {
    id: string;
    name: string;
    brand: string;
    price: string;
    image_url: string;
    match_score: number;
    purchase_link: string;
    price_cents?: number | null;
    currency?: string;
    is_locked?: boolean;
    is_placeholder?: boolean;
    color_hex?: string;
}

export interface ProductFeedPayload {
    products: Product[];
    isPlaceholder: boolean;
}

const WORKING_IMAGE_DOMAINS = ['myntassets.com'];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProduct(value: unknown): value is Product {
    return isRecord(value)
        && typeof value.id === 'string'
        && typeof value.name === 'string'
        && typeof value.brand === 'string'
        && typeof value.price === 'string'
        && typeof value.image_url === 'string'
        && typeof value.match_score === 'number'
        && Number.isFinite(value.match_score)
        && typeof value.purchase_link === 'string'
        && (value.price_cents === undefined
            || value.price_cents === null
            || (typeof value.price_cents === 'number' && Number.isFinite(value.price_cents)))
        && (value.currency === undefined || typeof value.currency === 'string');
}

function hasWorkingImage(url: string): boolean {
    return WORKING_IMAGE_DOMAINS.some((domain) => url.includes(domain));
}

export function parseProductFeedPayload(value: unknown): ProductFeedPayload | null {
    if (!isRecord(value) || !Array.isArray(value.products) || !value.products.every(isProduct)) {
        return null;
    }

    const products = [...value.products].sort((left, right) => {
        const leftImageRank = hasWorkingImage(left.image_url) ? 0 : 1;
        const rightImageRank = hasWorkingImage(right.image_url) ? 0 : 1;
        if (leftImageRank !== rightImageRank) return leftImageRank - rightImageRank;
        return right.match_score - left.match_score;
    });

    return {
        products,
        isPlaceholder: value.is_placeholder === true,
    };
}

function safeMessage(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const normalized = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    return normalized ? normalized.slice(0, 200) : null;
}

export async function productFeedHttpError(response: Response): Promise<string> {
    const fallback = `The catalogue request failed (${response.status}). Please try again.`;

    try {
        const payload: unknown = await response.json();
        if (!isRecord(payload)) return fallback;

        const detail = payload.detail;
        if (isRecord(detail)) {
            return safeMessage(detail.detail) ?? safeMessage(detail.message) ?? fallback;
        }

        return safeMessage(detail) ?? safeMessage(payload.message) ?? fallback;
    } catch {
        return fallback;
    }
}
