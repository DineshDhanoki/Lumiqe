'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { parseProductFeedPayload, type Product } from '@/lib/productFeed';

type ShopState = 'loading' | 'success' | 'empty' | 'locked' | 'error';
class InvalidProductsResponse extends Error {}

interface ShopYourColorsProps {
    season: string;
    palette: string[];
}

const ShopYourColors = React.memo(function ShopYourColors({ season, palette }: ShopYourColorsProps) {
    const [topProducts, setTopProducts] = useState<Product[]>([]);
    const [state, setState] = useState<ShopState>('loading');
    const [errorMessage, setErrorMessage] = useState('');
    const [retryVersion, setRetryVersion] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        async function fetchTopProducts() {
            setState('loading');
            setErrorMessage('');
            try {
                const url = new URL('/api/proxy/products', window.location.origin);
                url.searchParams.append('season', season);
                if (palette.length > 0) url.searchParams.append('palette', palette.join(','));
                url.searchParams.append('limit', '3');
                url.searchParams.append('vibe', 'Casual');
                url.searchParams.append('user_tier', 'free');
                const res = await fetch(url.toString(), { signal: controller.signal });
                if (!res.ok) throw new Error('fetch failed');
                const raw: unknown = await res.json();
                const data = parseProductFeedPayload(raw);
                if (!data || typeof raw !== 'object' || raw === null || !('total' in raw)
                    || typeof raw.total !== 'number' || !Number.isInteger(raw.total)
                    || raw.total < data.products.length || (data.products.length === 0 && raw.total !== 0)) {
                    throw new InvalidProductsResponse('invalid products response');
                }
                if (controller.signal.aborted) return;
                const unlocked = data.products.filter(product => !product.is_locked).slice(0, 3);
                setTopProducts(unlocked);
                setState(unlocked.length > 0 ? 'success' : data.products.length > 0 ? 'locked' : 'empty');
            } catch (error) {
                if (!controller.signal.aborted) {
                    setErrorMessage(error instanceof InvalidProductsResponse
                        ? 'The catalog returned invalid product data. Please try again.'
                        : 'Could not load products. Check your connection and try again.');
                    setState('error');
                }
            }
        }
        void fetchTopProducts();
        return () => controller.abort();
    }, [season, palette, retryVersion]);

    const feedUrl = `/feed?season=${encodeURIComponent(season)}&palette=${encodeURIComponent(palette.join(','))}`;

    return (
        <section className="bg-surface-container/50 border border-primary/10 p-6 md:p-8 rounded-3xl">
            <div className="flex items-center gap-2 mb-2">
                <span className="material-symbols-outlined text-xl text-primary">shopping_bag</span>
                <h3 className="text-xl font-bold text-on-surface">Shop Your Colors</h3>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm">Products that match your {season} palette</p>

            {state === 'loading' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[0, 1, 2].map(i => (
                        <div key={i} className="animate-pulse rounded-2xl bg-surface-container/30 border border-outline-variant/20">
                            <div className="aspect-[4/5] rounded-t-2xl bg-surface-container/50" />
                            <div className="p-3 space-y-2">
                                <div className="h-4 bg-surface-container/50 rounded w-3/4" />
                                <div className="h-3 bg-surface-container/50 rounded w-1/2" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : state === 'error' ? (
                <div role="alert" className="text-center py-8">
                    <p className="text-on-surface-variant text-sm mb-4">{errorMessage}</p>
                    <button type="button" onClick={() => setRetryVersion(version => version + 1)} className="text-sm font-semibold text-primary underline">Retry</button>
                </div>
            ) : state === 'locked' ? (
                <div className="text-center py-8">
                    <p className="text-on-surface-variant text-sm mb-4">These matches are currently locked.</p>
                    <Link href={feedUrl} className="text-sm font-semibold text-primary underline">View all matches</Link>
                </div>
            ) : state === 'success' ? (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {topProducts.slice(0, 3).map((product, idx) => {
                            const proxyImg = product.image_url && !product.image_url.startsWith('/')
                                ? `/api/image-proxy?url=${encodeURIComponent(product.image_url)}`
                                : product.image_url;
                            return (
                                <a key={product.id || idx} href={product.purchase_link} target="_blank" rel="noopener noreferrer"
                                    className="group relative flex flex-col rounded-2xl border border-outline-variant/20 bg-surface-container/30 hover:bg-surface-container/50 transition-colors overflow-hidden">
                                    <div className="relative aspect-[4/5] w-full bg-surface-container/20 overflow-hidden">
                                        {proxyImg ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={proxyImg} alt={product.name}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center">
                                                <span className="material-symbols-outlined text-4xl text-on-surface-variant/20">shopping_bag</span>
                                            </div>
                                        )}
                                        {product.match_score > 0 && (
                                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-surface/80 backdrop-blur-sm text-[10px] font-bold text-on-surface border border-outline-variant/20">
                                                {Math.round(product.match_score)}% Match
                                            </span>
                                        )}
                                    </div>
                                    <div className="p-3 space-y-1">
                                        <h4 className="text-sm font-semibold text-on-surface leading-tight line-clamp-2">{product.name}</h4>
                                        <div className="flex justify-between items-center text-xs">
                                            <span className="text-on-surface-variant">{product.brand}</span>
                                            <span className="text-on-surface font-medium">{product.price}</span>
                                        </div>
                                    </div>
                                </a>
                            );
                        })}
                    </div>
                    <div className="mt-5 text-center">
                        <Link href={feedUrl} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80 transition-colors">
                        Browse all matches <span className="material-symbols-outlined text-base">arrow_forward</span>
                        </Link>
                    </div>
                </>
            ) : (
                <div className="text-center py-8">
                    <span className="material-symbols-outlined text-5xl text-on-surface-variant/20 mx-auto mb-3 block">shopping_bag</span>
                    <p className="text-on-surface-variant text-sm mb-4">Products coming soon for your season</p>
                    <Link href={feedUrl} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80 transition-colors">
                        Save palette &amp; browse later <span className="material-symbols-outlined text-base">arrow_forward</span>
                    </Link>
                </div>
            )}
        </section>
    );
});

export default ShopYourColors;
