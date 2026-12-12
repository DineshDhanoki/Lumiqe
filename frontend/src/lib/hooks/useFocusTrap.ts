import { useEffect, useRef, useCallback, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(', ');

interface UseFocusTrapOptions {
    onClose?: () => void;
    inertOutside?: boolean;
}

interface UseFocusTrapReturn {
    trapRef: RefObject<HTMLDivElement | null>;
}

function useFocusTrap(options?: UseFocusTrapOptions): UseFocusTrapReturn {
    const trapRef = useRef<HTMLDivElement | null>(null);
    const previousActiveRef = useRef<HTMLElement | null>(null);
    const { onClose, inertOutside = false } = options ?? {};

    const getFocusableElements = useCallback((): HTMLElement[] => {
        if (!trapRef.current) {
            return [];
        }
        const elements = trapRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        return Array.from(elements);
    }, []);

    useEffect(() => {
        previousActiveRef.current = document.activeElement as HTMLElement | null;

        const container = trapRef.current;
        if (!container) {
            return;
        }

        const focusable = getFocusableElements();
        if (focusable.length > 0) {
            focusable[0].focus();
        }

        const outsideElements: Array<{
            element: HTMLElement;
            inert: boolean;
            inertAttribute: string | null;
            hadInertAttribute: boolean;
            ariaHidden: string | null;
        }> = [];

        if (inertOutside) {
            let current: HTMLElement = container;

            while (current.parentElement) {
                const parent = current.parentElement;

                for (const sibling of Array.from(parent.children)) {
                    if (sibling === current || !(sibling instanceof HTMLElement)) {
                        continue;
                    }

                    outsideElements.push({
                        element: sibling,
                        inert: sibling.inert,
                        inertAttribute: sibling.getAttribute('inert'),
                        hadInertAttribute: sibling.hasAttribute('inert'),
                        ariaHidden: sibling.getAttribute('aria-hidden'),
                    });
                    sibling.inert = true;
                    sibling.setAttribute('inert', '');
                    sibling.setAttribute('aria-hidden', 'true');
                }

                if (parent === document.body) {
                    break;
                }
                current = parent;
            }
        }

        return () => {
            for (const outside of outsideElements) {
                outside.element.inert = outside.inert;
                if (outside.hadInertAttribute) {
                    outside.element.setAttribute('inert', outside.inertAttribute ?? '');
                } else {
                    outside.element.removeAttribute('inert');
                }
                if (outside.ariaHidden === null) {
                    outside.element.removeAttribute('aria-hidden');
                } else {
                    outside.element.setAttribute('aria-hidden', outside.ariaHidden);
                }
            }

            if (previousActiveRef.current && typeof previousActiveRef.current.focus === 'function') {
                previousActiveRef.current.focus();
            }
        };
    }, [getFocusableElements, inertOutside]);

    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent): void {
            if (event.key === 'Escape' && onClose) {
                event.preventDefault();
                onClose();
                return;
            }

            if (event.key !== 'Tab') {
                return;
            }

            const focusable = getFocusableElements();
            if (focusable.length === 0) {
                event.preventDefault();
                return;
            }

            const firstElement = focusable[0];
            const lastElement = focusable[focusable.length - 1];

            if (event.shiftKey) {
                if (!trapRef.current?.contains(document.activeElement) || document.activeElement === firstElement) {
                    event.preventDefault();
                    lastElement.focus();
                }
            } else {
                if (!trapRef.current?.contains(document.activeElement) || document.activeElement === lastElement) {
                    event.preventDefault();
                    firstElement.focus();
                }
            }
        }

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [getFocusableElements, onClose]);

    return { trapRef };
}

export { useFocusTrap };
export type { UseFocusTrapReturn, UseFocusTrapOptions };
