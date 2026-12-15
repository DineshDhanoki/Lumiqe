import type { CuratedOutfit } from '@/components/OutfitDisplay';

export type ShoppingGender = 'male' | 'female';

export const SHOPPING_CACHE_VERSION = 1;
export const SHOPPING_CACHE_MAX_AGE_MS = 30 * 60 * 1000;
export const LEGACY_SHOPPING_CACHE_KEY = 'lumiqe-outfit';

interface ShoppingAgentCacheEnvelope {
    version: typeof SHOPPING_CACHE_VERSION;
    accountId: string;
    palette: string[];
    gender: ShoppingGender;
    outfit: CuratedOutfit;
    createdAt: number;
}

interface CacheContext {
    accountId: string;
    palette: string[];
    gender?: ShoppingGender;
}

const OUTFIT_SLOTS = [
    'upper',
    'layering',
    'lower',
    'shoes',
    'watch',
    'bag',
    'eyewear',
    'jewelry',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProductItem(value: unknown): boolean {
    return isRecord(value)
        && typeof value.name === 'string'
        && typeof value.price === 'string'
        && typeof value.image_url === 'string'
        && typeof value.product_url === 'string';
}

function isCuratedOutfit(value: unknown): value is CuratedOutfit {
    return isRecord(value)
        && typeof value.look_name === 'string'
        && OUTFIT_SLOTS.every((slot) => isProductItem(value[slot]));
}

function arraysEqual(left: string[], right: string[]): boolean {
    return left.length === right.length && left.every((value, index) => value === right[index]);
}

function isEnvelope(value: unknown): value is ShoppingAgentCacheEnvelope {
    return isRecord(value)
        && value.version === SHOPPING_CACHE_VERSION
        && typeof value.accountId === 'string'
        && Array.isArray(value.palette)
        && value.palette.every((color) => typeof color === 'string')
        && (value.gender === 'male' || value.gender === 'female')
        && typeof value.createdAt === 'number'
        && Number.isFinite(value.createdAt)
        && isCuratedOutfit(value.outfit);
}

export function normalizePalette(paletteParam: string): string[] {
    const normalized: string[] = [];

    for (const rawColor of paletteParam.split(',')) {
        const color = rawColor.trim().toLowerCase();
        if (/^#[0-9a-f]{6}$/.test(color)) {
            normalized.push(color);
        } else if (/^#[0-9a-f]{3}$/.test(color)) {
            normalized.push(`#${color.slice(1).split('').map((character) => character.repeat(2)).join('')}`);
        }
    }

    return normalized;
}

export function shoppingCacheKey(accountId: string): string {
    return `lumiqe-outfit:v${SHOPPING_CACHE_VERSION}:${encodeURIComponent(accountId)}`;
}

export function removeLegacyShoppingCache(storage: Storage): void {
    try {
        storage.removeItem(LEGACY_SHOPPING_CACHE_KEY);
    } catch {
        // Storage can be unavailable in privacy-restricted browser contexts.
    }
}

export function clearShoppingAgentCache(storage: Storage, accountId: string): void {
    try {
        storage.removeItem(shoppingCacheKey(accountId));
    } catch {
        // Cache cleanup is best-effort; failure must not block the shopping flow.
    }
}

export function readShoppingAgentCache(
    storage: Storage,
    context: CacheContext,
    now = Date.now(),
): ShoppingAgentCacheEnvelope | null {
    const key = shoppingCacheKey(context.accountId);

    try {
        const raw = storage.getItem(key);
        if (!raw) return null;

        const parsed: unknown = JSON.parse(raw);
        const valid = isEnvelope(parsed)
            && parsed.accountId === context.accountId
            && arraysEqual(parsed.palette, context.palette)
            && (context.gender === undefined || parsed.gender === context.gender)
            && parsed.createdAt <= now
            && now - parsed.createdAt <= SHOPPING_CACHE_MAX_AGE_MS;

        if (!valid) {
            storage.removeItem(key);
            return null;
        }

        return parsed;
    } catch {
        try {
            storage.removeItem(key);
        } catch {
            // Ignore cleanup failures after an unreadable cache entry.
        }
        return null;
    }
}

export function writeShoppingAgentCache(
    storage: Storage,
    context: Required<CacheContext>,
    outfit: CuratedOutfit,
    createdAt = Date.now(),
): void {
    const envelope: ShoppingAgentCacheEnvelope = {
        version: SHOPPING_CACHE_VERSION,
        accountId: context.accountId,
        palette: [...context.palette],
        gender: context.gender,
        outfit,
        createdAt,
    };

    try {
        storage.setItem(shoppingCacheKey(context.accountId), JSON.stringify(envelope));
    } catch {
        // Outfit generation still succeeds when browser storage is unavailable or full.
    }
}
