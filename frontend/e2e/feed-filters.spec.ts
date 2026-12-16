import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

const products = [
    {
        id: 'low',
        name: 'Low Match Shirt',
        brand: 'Example',
        price: '₹999',
        price_cents: 99900,
        currency: 'INR',
        image_url: '',
        match_score: 60,
        purchase_link: 'https://example.com/low',
    },
    {
        id: 'high',
        name: 'High Match Coat',
        brand: 'Example',
        price: '₹4,999',
        price_cents: 499900,
        currency: 'INR',
        image_url: '',
        match_score: 95,
        purchase_link: 'https://example.com/high',
    },
];

test.describe('Product feed filters', () => {
    test.beforeEach(async ({ page }) => {
        await page.route('**/api/proxy/products**', async (route) => {
            await route.fulfill({ json: { products } });
        });
    });

    test('supports keyboard use, viewport layout, and URL restoration', async ({ page }) => {
        await page.goto('/feed?season=Deep%20Autumn&palette=%23AABBCC');
        await page.getByRole('button', { name: "Men's", exact: true }).click();
        await expect(page.getByText('High Match Coat')).toBeVisible();

        const trigger = page.getByRole('button', { name: 'Product filters' });
        await trigger.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Sort & filter' });
        await expect(dialog).toBeVisible();

        const box = await dialog.boundingBox();
        const viewport = page.viewportSize();
        expect(box).not.toBeNull();
        expect(viewport).not.toBeNull();
        if (box && viewport) {
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        }

        await dialog.getByRole('radio', { name: 'Best match first' }).click();
        await expect(page).toHaveURL(/sort=match-desc/);
        await expect(dialog.getByRole('radio', { name: 'Best match first' })).toBeChecked();
        await dialog.getByRole('radio', { name: '70% or better' }).click();
        await expect(page).toHaveURL(/minMatch=70/);
        await expect(dialog.getByRole('radio', { name: '70% or better' })).toBeChecked();
        await expect(page.getByText('Low Match Shirt')).toBeHidden();

        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();

        await page.reload();
        await page.getByRole('button', { name: "Men's", exact: true }).click();
        await expect(page.getByText('High Match Coat')).toBeVisible();
        await expect(page.getByText('Low Match Shirt')).toBeHidden();
        await page.getByRole('button', { name: 'Product filters, 2 active' }).click();
        await expect(page.getByRole('radio', { name: 'Best match first' })).toBeChecked();
        await expect(page.getByRole('radio', { name: '70% or better' })).toBeChecked();
    });
});
