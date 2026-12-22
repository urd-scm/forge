import { expect, test } from '@playwright/test';
import { expectInert, watch } from './helpers';

test('a source is highlighted, its lines numbered and each one linked', async ({ page }) => {
	const seen = watch(page);
	await page.goto('/fixture/blob/main/src/big.rs');
	await expect(page.locator('main header')).toContainText('rust');
	const rows = page.locator('.code .row');
	await expect(rows).toHaveCount(1999);
	await expect(page.locator('.code .tk-keyword').first()).toBeVisible();
	// A comment holds `<tag>`: shown as text.
	await expect(rows.nth(7)).toContainText('"quoted" <tag> & more');
	await page.locator('#L12 a').click();
	await expect(page).toHaveURL('/fixture/blob/main/src/big.rs#L12');
	await expectInert(page, seen);
});

test('a file links to its raw bytes and its history', async ({ page, request }) => {
	await page.goto('/fixture/blob/main/src/main.rs');
	await expect(page.getByRole('link', { name: 'Raw' })).toHaveAttribute(
		'href',
		'/fixture/raw/main/src/main.rs'
	);
	const raw = await request.get('/fixture/raw/main/src/main.rs');
	expect(raw.headers()['content-type']).toBe('text/plain; charset=utf-8');
	expect(await raw.text()).toContain('hello from main');
	await page.getByRole('link', { name: 'History', exact: true }).last().click();
	await expect(page).toHaveURL('/fixture/log/main/src/main.rs');
	await expect(page.locator('main')).toContainText('Change main while the feature is made');
});

test('a binary file is named, not shown, and can be downloaded', async ({ page, request }) => {
	await page.goto('/fixture/blob/main/assets/blob.bin');
	await expect(page.locator('main')).toContainText('A binary file, not shown.');
	const raw = await request.get('/fixture/raw/main/assets/blob.bin');
	expect(raw.headers()['content-type']).toBe('application/octet-stream');
	expect(raw.headers()['content-disposition']).toContain('attachment');
	expect((await raw.body()).length).toBe(4096);
});

test('a file too large to show says how large it is and what the forge shows', async ({ page }) => {
	await page.goto('/fixture/blob/main/assets/large.txt');
	await expect(page.locator('main')).toContainText(
		'This file is 2.5 MiB: the forge shows files up to 1.0 MiB.'
	);
	await expect(page.locator('.code')).toHaveCount(0);
});

test('a long file is shown whole', async ({ page }) => {
	await page.goto('/fixture/blob/main/assets/numbers.txt');
	await expect(page.locator('.code .row')).toHaveCount(12000);
	await expect(page.locator('#L12000')).toContainText('11999');
});

test('an image is shown from its raw bytes', async ({ page }) => {
	await page.goto('/fixture/blob/main/assets/logo.png');
	const image = page.locator('main img');
	await expect(image).toHaveAttribute('src', '/fixture/raw/main/assets/logo.png');
	expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test('a symbolic link names its target', async ({ page }) => {
	await page.goto('/fixture/blob/main/src/readme-link');
	await expect(page.locator('main')).toContainText('A symbolic link to ../README.md.');
});

test('a file that is not UTF-8 is shown, and says so', async ({ page }) => {
	await page.goto('/fixture/blob/main/hostile/latin1.txt');
	await expect(page.locator('main')).toContainText('not UTF-8');
	await expect(page.locator('.code .row')).toHaveCount(2);
});

test('an HTML file and a README are shown as code on their own pages', async ({ page }) => {
	const seen = watch(page);
	await page.goto('/fixture/blob/main/hostile/page.html');
	await expect(page.locator('.code')).toContainText('<script>alert("html")</script>');
	await expectInert(page, seen);
	await page.goto('/fixture/blob/main/README.md');
	await expect(page.locator('.code .row').first()).toHaveText(/# Fixture/);
});

test('a file at an older revision shows what it held then', async ({ page }) => {
	await page.goto('/fixture/blob/tag%23v0.1/src/main.rs');
	await expect(page.locator('.code')).toContainText('hello from the fixture');
});
