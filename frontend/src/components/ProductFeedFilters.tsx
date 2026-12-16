'use client';

import { useEffect, useRef, useState } from 'react';

import type { MatchThreshold, ProductSort } from '@/lib/productFeedView';

interface ProductFeedFiltersProps {
    sort: ProductSort;
    minimumMatch: MatchThreshold;
    priceSortingAvailable: boolean;
    onChange: (sort: ProductSort, minimumMatch: MatchThreshold) => void;
}

const SORT_OPTIONS: Array<{ value: ProductSort; label: string; needsPrice?: boolean }> = [
    { value: 'recommended', label: 'Recommended' },
    { value: 'match-desc', label: 'Best match first' },
    { value: 'price-asc', label: 'Price: low to high', needsPrice: true },
    { value: 'price-desc', label: 'Price: high to low', needsPrice: true },
];

const MATCH_OPTIONS: Array<{ value: MatchThreshold; label: string }> = [
    { value: 0, label: 'Any match' },
    { value: 50, label: '50% or better' },
    { value: 70, label: '70% or better' },
    { value: 90, label: '90% or better' },
];

export default function ProductFeedFilters({
    sort,
    minimumMatch,
    priceSortingAvailable,
    onChange,
}: ProductFeedFiltersProps) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const activeCount = Number(sort !== 'recommended') + Number(minimumMatch > 0);

    const closeAndRestoreFocus = () => {
        setOpen(false);
        triggerRef.current?.focus();
    };

    useEffect(() => {
        if (!open) return;

        const selectedOption = popoverRef.current?.querySelector<HTMLInputElement>('input:checked:not(:disabled)');
        selectedOption?.focus();

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeAndRestoreFocus();
            }
        };
        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (!popoverRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
                setOpen(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('pointerdown', handlePointerDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('pointerdown', handlePointerDown);
        };
    }, [open]);

    return (
        <div className="relative">
            <button
                ref={triggerRef}
                type="button"
                aria-label={activeCount > 0 ? `Product filters, ${activeCount} active` : 'Product filters'}
                aria-expanded={open}
                aria-controls="product-feed-filter-panel"
                aria-haspopup="dialog"
                onClick={() => setOpen((current) => !current)}
                className="relative p-2.5 rounded-full bg-surface-container ghost-border hover:border-primary/30 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
                <span className="material-symbols-outlined text-xl text-on-surface-variant" aria-hidden="true">filter_list</span>
                {activeCount > 0 && (
                    <span
                        aria-hidden="true"
                        className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-on-primary"
                    >
                        {activeCount}
                    </span>
                )}
            </button>

            {open && (
                <div
                    ref={popoverRef}
                    id="product-feed-filter-panel"
                    role="dialog"
                    aria-modal="false"
                    aria-labelledby="product-feed-filter-heading"
                    className="absolute right-0 z-30 mt-3 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-primary/15 bg-surface-container p-5 shadow-2xl"
                >
                    <div className="mb-5 flex items-center justify-between gap-4">
                        <h2 id="product-feed-filter-heading" className="font-display text-xl font-bold text-on-surface">
                            Sort & filter
                        </h2>
                        <button
                            type="button"
                            onClick={closeAndRestoreFocus}
                            aria-label="Close product filters"
                            className="rounded-full p-1 text-on-surface-variant hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                            <span className="material-symbols-outlined" aria-hidden="true">close</span>
                        </button>
                    </div>

                    <fieldset className="mb-6">
                        <legend className="mb-3 text-xs font-bold uppercase tracking-widest text-on-surface-variant">Sort by</legend>
                        <div className="space-y-2">
                            {SORT_OPTIONS.map((option) => {
                                const disabled = option.needsPrice && !priceSortingAvailable;
                                return (
                                    <label
                                        key={option.value}
                                        className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer hover:bg-surface-container-high'}`}
                                    >
                                        <input
                                            type="radio"
                                            name="product-sort"
                                            value={option.value}
                                            checked={sort === option.value}
                                            disabled={disabled}
                                            onChange={() => onChange(option.value, minimumMatch)}
                                            className="accent-primary"
                                        />
                                        <span>{option.label}</span>
                                    </label>
                                );
                            })}
                        </div>
                        {!priceSortingAvailable && (
                            <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                                Price sorting is unavailable when catalogue prices are missing or use different currencies.
                            </p>
                        )}
                    </fieldset>

                    <fieldset>
                        <legend className="mb-3 text-xs font-bold uppercase tracking-widest text-on-surface-variant">Minimum match</legend>
                        <div className="grid grid-cols-2 gap-2">
                            {MATCH_OPTIONS.map((option) => (
                                <label
                                    key={option.value}
                                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-surface-container-high"
                                >
                                    <input
                                        type="radio"
                                        name="product-match-threshold"
                                        value={option.value}
                                        checked={minimumMatch === option.value}
                                        onChange={() => onChange(sort, option.value)}
                                        className="accent-primary"
                                    />
                                    <span>{option.label}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>

                    <button
                        type="button"
                        disabled={activeCount === 0}
                        onClick={() => onChange('recommended', 0)}
                        className="mt-6 w-full rounded-[10px] border border-primary/20 px-4 py-3 text-xs font-bold uppercase tracking-widest text-primary transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        Reset filters
                    </button>
                </div>
            )}
        </div>
    );
}
