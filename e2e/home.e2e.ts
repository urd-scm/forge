import { expect, test } from '@playwright/test';
import { expectInert, watch } from './helpers';

test('a repository shows its README, its files, its latest changes, refs and tags', async ({
	page
}) => {
	const seen = watch(page);
	await page.goto('/fixture');
	await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('fixture');

	const readme = page.locator('section.readme');
	await expect(readme.getByRole('heading', { name: 'Fixture' })).toBeVisible();
	// A relative link of the README leads to the file at the same revision.
	await expect(readme.getByRole('link', { name: 'guide' })).toHaveAttribute(
		'href',
		'/fixture/blob/main/guide/introduction.md'
	);
	// Its image comes from the forge's raw view, and loads.
	const image = readme.locator('img');
	await expect(image).toHaveAttribute('src', '/fixture/raw/main/assets/logo.png');
	expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

	const listing = page.locator('table.listing');
	await expect(listing.getByRole('link', { name: 'assets' })).toHaveAttribute(
		'href',
		'/fixture/tree/main/assets'
	);
	await expect(listing.getByRole('link', { name: 'README.md' })).toHaveAttribute(
		'href',
		'/fixture/blob/main/README.md'
	);

	await expect(page.getByRole('link', { name: 'Count to 120' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'feature/nested-name' })).toHaveAttribute(
		'href',
		'/fixture/tree/feature%2Fnested-name'
	);
	await expect(page.getByRole('link', { name: 'v1.0' })).toHaveAttribute(
		'href',
		'/fixture/tree/tag%23v1.0'
	);
	await expectInert(page, seen);
});

test('the links of a repository lead to pages that answer', async ({ page, request }) => {
	await page.goto('/fixture');
	const links = await page
		.locator('main a[href^="/"]')
		.evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute('href') ?? ''))]);
	expect(links.length).toBeGreaterThan(20);
	for (const link of links) {
		const response = await request.get(link);
		expect(response.status(), link).toBe(200);
	}
});

test('a repository without history says so', async ({ page }) => {
	await page.goto('/empty');
	await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('empty');
	await expect(page.locator('main')).toContainText('No history yet');
});

test('a repository the server lacks is not found, and says which', async ({ page }) => {
	const response = await page.goto('/missing');
	expect(response?.status()).toBe(404);
	await expect(page.locator('main')).toContainText('The server has no repository named missing.');
});

test('a repository the configuration does not list is not found', async ({ page }) => {
	const response = await page.goto('/nowhere');
	expect(response?.status()).toBe(404);
});
