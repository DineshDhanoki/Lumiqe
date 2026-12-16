'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { motion } from 'framer-motion';

import VibeSelector from '@/components/VibeSelector';
import SubscriptionModal from '@/components/SubscriptionModal';
import ProductCard from '@/components/ProductCard';
import ProductFeedFilters from '@/components/ProductFeedFilters';
import { useTranslation } from '@/lib/hooks/useTranslation';
import AppLayout from '@/components/layout/AppLayout';
import {
    parseProductFeedPayload,
    productFeedHttpError,
} from '@/lib/productFeed';
import type { Product } from '@/lib/productFeed';
import {
    applyProductFeedView,
    canSortProductsByPrice,
    matchThresholdFromParam,
    productSortFromParam,
} from '@/lib/productFeedView';
import type { MatchThreshold, ProductSort } from '@/lib/productFeedView';

type FeedState =
    | { status: 'idle' | 'loading' | 'empty' | 'placeholder'; products: Product[]; error: null }
    | { status: 'success'; products: Product[]; error: null }
    | { status: 'error'; products: Product[]; error: string };

class ProductFeedDisplayError extends Error {
}

function FeedContent() {
    const { t } = useTranslation();
    const pathname = usePathname();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { data: session } = useSession();
    const season = searchParams.get('season') || 'Deep Autumn';
    const paletteParam = searchParams.get('palette') || '';
    const isPremiumUser = !!session?.isPremium;
    const productSort = productSortFromParam(searchParams.get('sort'));
    const minimumMatch = matchThresholdFromParam(searchParams.get('minMatch'));

    // Gender state — user picks before seeing products
    const [gender, setGender] = useState<string | null>(null);

    const [vibe, setVibe] = useState('Casual');
    const [feed, setFeed] = useState<FeedState>({ status: 'idle', products: [], error: null });
    const [retryVersion, setRetryVersion] = useState(0);
    const requestGeneration = useRef(0);
    const teaserRequestPending = useRef(false);

    // PLG State
    const [usedPremiumTeaser, setUsedPremiumTeaser] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);

    useEffect(() => {
        if (!gender) return;

        const requestGender = gender;
        const controller = new AbortController();
        const generation = ++requestGeneration.current;
        const isCurrentRequest = () => (
            !controller.signal.aborted && generation === requestGeneration.current
        );

        async function fetchProducts() {
            setFeed({ status: 'loading', products: [], error: null });
            try {
                // Determine if this is a teaser request
                const isTeaserRequest = !isPremiumUser && teaserRequestPending.current;

                // Hit the dynamic catalog endpoint with gatekeeper arguments
                const url = new URL('/api/proxy/products', window.location.origin);
                url.searchParams.append('season', season);
                url.searchParams.append('gender', requestGender);
                url.searchParams.append('vibe', vibe);
                url.searchParams.append('is_teaser_request', isPremiumUser ? 'false' : isTeaserRequest.toString());

                // Pass palette for Delta-E precision scoring
                if (paletteParam) {
                    url.searchParams.append('palette', paletteParam);
                }

                const response = await fetch(url.toString(), {
                    signal: controller.signal,
                });
                if (!isCurrentRequest()) return;

                if (!response.ok) {
                    throw new ProductFeedDisplayError(await productFeedHttpError(response));
                }

                let rawPayload: unknown;
                try {
                    rawPayload = await response.json();
                } catch {
                    throw new ProductFeedDisplayError(
                        'The catalogue returned unreadable data. Please try again.',
                    );
                }
                if (!isCurrentRequest()) return;

                const payload = parseProductFeedPayload(rawPayload);
                if (!payload) {
                    throw new ProductFeedDisplayError(
                        'The catalogue returned an unexpected response. Please try again.',
                    );
                }

                if (isTeaserRequest) teaserRequestPending.current = false;

                setFeed({
                    status: payload.isPlaceholder
                        ? 'placeholder'
                        : payload.products.length === 0 ? 'empty' : 'success',
                    products: payload.products,
                    error: null,
                });
            } catch (error: unknown) {
                if (!isCurrentRequest()) return;

                console.error('Product feed request failed');
                setFeed({
                    status: 'error',
                    products: [],
                    error: error instanceof ProductFeedDisplayError
                        ? error.message
                        : 'We could not load the catalogue. Check your connection and try again.',
                });
            }
        }

        void fetchProducts();

        return () => {
            controller.abort();
        };
    }, [season, gender, vibe, paletteParam, isPremiumUser, retryVersion]);

    const handleVibeSelect = (selectedVibe: string) => {
        if (selectedVibe === 'Casual') {
            teaserRequestPending.current = false;
            setVibe('Casual');
            return;
        }

        // Premium user — all vibes unlocked
        if (isPremiumUser) {
            teaserRequestPending.current = false;
            setVibe(selectedVibe);
            return;
        }

        // Free user — Premium Vibe Clicked
        if (!usedPremiumTeaser) {
            // Unlocked first peek
            teaserRequestPending.current = true;
            setVibe(selectedVibe);
            setUsedPremiumTeaser(true); // Burn the teaser
        } else {
            // Already used teaser — hard paywall
            setIsModalOpen(true);
        }
    };

    const updateProductView = (sort: ProductSort, threshold: MatchThreshold) => {
        const nextParams = new URLSearchParams(searchParams.toString());
        if (sort === 'recommended') nextParams.delete('sort');
        else nextParams.set('sort', sort);
        if (threshold === 0) nextParams.delete('minMatch');
        else nextParams.set('minMatch', String(threshold));

        const query = nextParams.toString();
        router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
    };

    const visibleProducts = useMemo(
        () => applyProductFeedView(feed.products, productSort, minimumMatch),
        [feed.products, productSort, minimumMatch],
    );
    const priceSortingAvailable = canSortProductsByPrice(feed.products);

    return (
        <>
            {/* Editorial Header */}
            <header className="mb-12">
                <h1 className="font-display text-6xl md:text-8xl text-on-surface mb-4">The Feed</h1>
                <p className="font-headline text-sm text-on-surface-variant tracking-widest uppercase">
                    Curated Excellence for Your Aesthetic
                </p>
            </header>

            {/* Gender Selection — shown before any products */}
            {!gender ? (
                <div className="flex flex-col items-center justify-center mt-16">
                    <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                        <span className="material-symbols-outlined text-4xl text-primary">person</span>
                    </div>
                    <h2 className="font-display text-3xl text-on-surface mb-2">{t('selectYourStyle')}</h2>
                    <p className="text-on-surface-variant text-sm mb-8 text-center">{t('selectYourStyleDesc')}</p>
                    <div className="flex gap-4 max-w-sm w-full">
                        <button
                            onClick={() => setGender('male')}
                            className="flex-1 py-4 rounded-[10px] bg-surface-container ghost-border hover:border-primary/30 text-on-surface font-headline font-semibold transition-all text-center"
                        >
                            Men&apos;s
                        </button>
                        <button
                            onClick={() => setGender('female')}
                            className="flex-1 py-4 rounded-[10px] bg-surface-container ghost-border hover:border-primary/30 text-on-surface font-headline font-semibold transition-all text-center"
                        >
                            Women&apos;s
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    {/* Gender Toggle + Filter row */}
                    <div className="flex items-center justify-between mb-8">
                        <div className="flex bg-surface-container/30 rounded-full p-1 border border-primary/10">
                            <button
                                onClick={() => setGender('male')}
                                className={`px-5 py-2 rounded-full text-xs font-headline font-semibold uppercase tracking-wider transition-all ${gender === 'male'
                                    ? 'bg-primary-container text-on-primary shadow-sm'
                                    : 'text-on-surface-variant hover:text-on-surface'
                                    }`}
                            >
                                Men&apos;s
                            </button>
                            <button
                                onClick={() => setGender('female')}
                                className={`px-5 py-2 rounded-full text-xs font-headline font-semibold uppercase tracking-wider transition-all ${gender === 'female'
                                    ? 'bg-primary-container text-on-primary shadow-sm'
                                    : 'text-on-surface-variant hover:text-on-surface'
                                    }`}
                            >
                                Women&apos;s
                            </button>
                        </div>
                        <ProductFeedFilters
                            sort={productSort}
                            minimumMatch={minimumMatch}
                            priceSortingAvailable={priceSortingAvailable}
                            onChange={updateProductView}
                        />
                    </div>

                    {/* Vibe Selector Tabs */}
                    <div className="mb-10 overflow-x-auto pb-2 scrollbar-none">
                        <VibeSelector currentVibe={vibe} onSelectVibe={handleVibeSelect} isPremiumUser={isPremiumUser} />
                    </div>

                    {feed.status === 'loading' ? (
                        <div
                            className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-6"
                            role="status"
                            aria-label="Loading products"
                        >
                            {[...Array(8)].map((_, i) => (
                                <div key={`skeleton-${i}`} className="aspect-[3/4] rounded-2xl bg-surface-container/30 animate-pulse" />
                            ))}
                        </div>
                    ) : feed.status === 'error' ? (
                        <div
                            role="alert"
                            className="flex flex-col items-center justify-center min-h-64 text-center mt-12 px-6"
                        >
                            <span className="material-symbols-outlined text-5xl text-primary/70 mb-4" aria-hidden="true">cloud_off</span>
                            <h2 className="text-xl font-semibold text-on-surface mb-2">Catalogue unavailable</h2>
                            <p className="text-on-surface-variant max-w-md mb-6">{feed.error}</p>
                            <button
                                type="button"
                                onClick={() => setRetryVersion((version) => version + 1)}
                                className="px-6 py-3 rounded-[10px] bg-primary-container text-on-primary font-headline font-bold text-xs uppercase tracking-widest hover:opacity-90 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                            >
                                Retry
                            </button>
                        </div>
                    ) : feed.status === 'placeholder' ? (
                        /* Premium vibe — no real items scraped yet. Show a premium locked grid */
                        <div className="relative">
                            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-6">
                                {[...Array(8)].map((_, i) => (
                                    <motion.div
                                        key={`ph-${i}`}
                                        initial={{ opacity: 0, y: 20 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: i * 0.05 }}
                                        onClick={() => setIsModalOpen(true)}
                                        className="aspect-[3/4] rounded-2xl bg-surface-container/20 ghost-border flex items-center justify-center cursor-pointer hover:bg-surface-container/30 transition-colors"
                                    >
                                        <div className="w-10 h-10 rounded-full bg-surface/60 backdrop-blur-sm border border-primary/10 flex items-center justify-center">
                                            <span className="material-symbols-outlined text-base text-on-surface-variant">lock</span>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.3 }}
                                className="mt-8 text-center"
                            >
                                <p className="text-on-surface-variant text-sm mb-4">{t('thisUnlocksWithPremium')}</p>
                                <button
                                    onClick={() => setIsModalOpen(true)}
                                    className="px-8 py-3 rounded-[10px] bg-primary-container hover:bg-primary text-on-primary font-headline font-bold text-xs uppercase tracking-widest transition-all"
                                >
                                    {t('unlockPremiumVibes')}
                                </button>
                            </motion.div>
                        </div>
                    ) : feed.status === 'empty' ? (
                        <div className="flex flex-col items-center justify-center h-64 text-center mt-12">
                            <p className="text-on-surface-variant mb-4">{t('curatingCatalog')}</p>
                        </div>
                    ) : feed.status === 'success' && visibleProducts.length === 0 ? (
                        <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
                            <h2 className="mb-2 text-xl font-semibold text-on-surface">No matching products</h2>
                            <p className="mb-6 max-w-md text-sm text-on-surface-variant">
                                Try lowering the minimum match or reset the current filters.
                            </p>
                            <button
                                type="button"
                                onClick={() => updateProductView('recommended', 0)}
                                className="rounded-[10px] bg-primary-container px-6 py-3 text-xs font-bold uppercase tracking-widest text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                Reset filters
                            </button>
                        </div>
                    ) : feed.status === 'success' ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-6 pb-20">
                            {visibleProducts.map((product, idx) => (
                                <ProductCard
                                    key={product.id || `product-${idx}`}
                                    product={product}
                                    idx={idx}
                                    onLockedClick={() => setIsModalOpen(true)}
                                />
                            ))}
                        </div>
                    ) : null}

                    <SubscriptionModal
                        isOpen={isModalOpen}
                        onClose={() => setIsModalOpen(false)}
                    />
                </>
            )}
        </>
    );
}

export default function FeedPage() {
    return (
        <AppLayout>
            <Suspense fallback={<div className="text-on-surface-variant text-sm mt-10 font-label">Loading feed...</div>}>
                <FeedContent />
            </Suspense>
        </AppLayout>
    );
}
