import { expect, test } from '@playwright/test';
import { gitId } from './helpers';

test('a ref name typed in the picker opens the same view at that ref', async ({ page }) => {
	await page.goto('/fixture/tree/main/src');
	await page.getByLabel('Revision').fill('feature/nested-name');
	await page.getByRole('button', { name: 'Go' }).click();
	await expect(page).toHaveURL('/fixture/tree/feature%2Fnested-name/src');
});

test('a tag, a prefix of an id and a git commit id are taken too', async ({ page }) => {
	await page.goto('/fixture/log/main');
	await page.getByLabel('Revision').fill('v0.1');
	await page.getByRole('button', { name: 'Go' }).click();
	await expect(page).toHaveURL('/fixture/log/v0.1');
	await expect(page.locator('ol.rail > li')).toHaveCount(1);

	await page.goto('/fixture/changeset/main');
	const full = new URL(page.url()).pathname.split('/').pop() ?? '';
	await page.goto('/fixture');
	await page.getByLabel('Revision').fill(full.slice(0, 10));
	await page.getByRole('button', { name: 'Go' }).click();
	await expect(page).toHaveURL(`/fixture/tree/${full}`);

	await page.getByLabel('Revision').fill(`git#${gitId('v0.1')}`);
	await page.getByRole('button', { name: 'Go' }).click();
	await expect(page).toHaveURL(/\/fixture\/tree\/[0-9a-f]{64}$/);
	await expect(page.getByRole('link', { name: 'LICENSE', exact: true })).toBeVisible();
	await expect(page.locator('main')).toContainText('Start the fixture');
});

test('a revision the repository lacks says so', async ({ page }) => {
	await page.goto('/fixture');
	await page.getByLabel('Revision').fill('no-such-ref');
	await page.getByRole('button', { name: 'Go' }).click();
	await expect(page.locator('main')).toContainText('no-such-ref');
	expect((await page.request.get(page.url())).status()).toBe(404);
});

test('a name that is both a ref and a tag lists the ways to name each', async ({ page }) => {
	const response = await page.goto('/fixture/tree/both');
	expect(response?.status()).toBe(404);
	await expect(page.locator('main')).toContainText('both names more than one changeset.');
	const choices = page.locator('ul.choices a');
	await expect(choices).toHaveCount(2);
	await expect(choices.nth(0)).toHaveAttribute('href', '/fixture/tree/ref%23both');
	await expect(choices.nth(1)).toHaveAttribute('href', '/fixture/tree/tag%23both');
	await choices.nth(0).click();
	await expect(page.locator('main')).toContainText('Start the fixture');
});
