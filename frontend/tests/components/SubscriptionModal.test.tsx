import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SubscriptionModal from '../../src/components/SubscriptionModal';

function ModalHarness() {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <>
            <main data-testid="page-content">
                <button onClick={() => setIsOpen(true)}>Open subscription plans</button>
            </main>
            <SubscriptionModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
        </>
    );
}

describe('SubscriptionModal', () => {
    it('renders nothing when closed', () => {
        const { container } = render(<SubscriptionModal isOpen={false} onClose={vi.fn()} />);
        expect(container.firstChild).toBeNull();
    });

    it('renders modal content when open', () => {
        render(<SubscriptionModal isOpen={true} onClose={vi.fn()} />);
        const dialog = screen.getByRole('dialog', { name: /Unlock Premium Vibes/i });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAccessibleDescription(/used your free preview/i);
        expect(screen.getByText(/Unlock Premium Vibes/i)).toBeInTheDocument();
    });

    it('moves initial focus to the close button', () => {
        render(<SubscriptionModal isOpen={true} onClose={vi.fn()} />);
        expect(screen.getByRole('button', { name: /Close modal/i })).toHaveFocus();
    });

    it('renders upgrade CTA linking to the existing /pricing page', () => {
        render(<SubscriptionModal isOpen={true} onClose={vi.fn()} />);
        expect(screen.getByRole('link', { name: /Upgrade to premium/i })).toHaveAttribute('href', '/pricing');
    });

    it('closes the modal when the upgrade CTA is followed', () => {
        const onClose = vi.fn();
        render(<SubscriptionModal isOpen={true} onClose={onClose} />);
        fireEvent.click(screen.getByRole('link', { name: /Upgrade to premium/i }));
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('renders all premium perks', () => {
        render(<SubscriptionModal isOpen={true} onClose={vi.fn()} />);
        expect(screen.getByText(/Unlimited AI colour scans/i)).toBeInTheDocument();
        expect(screen.getByText(/AI Stylist chat/i)).toBeInTheDocument();
        expect(screen.getByText(/Daily outfit suggestions/i)).toBeInTheDocument();
    });

    it('calls onClose when backdrop clicked', () => {
        const onClose = vi.fn();
        render(<SubscriptionModal isOpen={true} onClose={onClose} />);
        fireEvent.click(screen.getByTestId('subscription-backdrop'));
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('closes on Escape', () => {
        const onClose = vi.fn();
        render(<SubscriptionModal isOpen={true} onClose={onClose} />);
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('wraps forward focus from the final control to the first control', () => {
        render(<SubscriptionModal isOpen={true} onClose={vi.fn()} />);
        const closeButton = screen.getByRole('button', { name: /Close modal/i });
        const finalButton = screen.getByRole('button', { name: /Stay on free plan/i });

        finalButton.focus();
        fireEvent.keyDown(document, { key: 'Tab' });

        expect(closeButton).toHaveFocus();
    });

    it('wraps reverse focus from the first control to the final control', () => {
        render(<SubscriptionModal isOpen={true} onClose={vi.fn()} />);
        const closeButton = screen.getByRole('button', { name: /Close modal/i });
        const finalButton = screen.getByRole('button', { name: /Stay on free plan/i });

        closeButton.focus();
        fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });

        expect(finalButton).toHaveFocus();
    });

    it('makes background content inert while open and restores it after close', () => {
        render(<ModalHarness />);
        const trigger = screen.getByRole('button', { name: /Open subscription plans/i });
        const pageContent = screen.getByTestId('page-content');

        trigger.focus();
        fireEvent.click(trigger);

        expect(pageContent).toHaveAttribute('inert');
        expect(pageContent).toHaveAttribute('aria-hidden', 'true');

        fireEvent.click(screen.getByRole('button', { name: /Close modal/i }));

        expect(pageContent).not.toHaveAttribute('inert');
        expect(pageContent).not.toHaveAttribute('aria-hidden');
        expect(trigger).toHaveFocus();
    });

    it('calls onClose when close button clicked', () => {
        const onClose = vi.fn();
        render(<SubscriptionModal isOpen={true} onClose={onClose} />);
        fireEvent.click(screen.getByRole('button', { name: /Close modal/i }));
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('calls onClose when Back to Casual clicked', () => {
        const onClose = vi.fn();
        render(<SubscriptionModal isOpen={true} onClose={onClose} />);
        fireEvent.click(screen.getByRole('button', { name: /Stay on free plan/i }));
        expect(onClose).toHaveBeenCalledOnce();
    });
});
