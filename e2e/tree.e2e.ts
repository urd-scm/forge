import { expect, test } from '@playwright/test';
import { expectInert, watch } from './helpers';

test('a folder lists its entries with their sizes, and what its folders hold', async ({ page }) => {
	await page.goto('/fixture/tree/main');
	const rows = page.locator('table.listing tr');
	const assets = rows.filter({ has: page.getByRole('link', { name: 'assets', exact: true }) });
	await expect(assets).toContainText('4 files');
	await expect(assets).toContainText('2.6 MiB');
	const guide = rows.filter({ has: page.getByRole('link', { name: 'guide', exact: true }) });
	await expect(guide).toContainText('2 files, 3 folders');
	const counter = rows.filter({ has: page.getByRole('link', { name: 'counter.txt' }) });
	await expect(counter).toContainText('4 B');
});

test('a folder leads into its folders, to its files and back up', async ({ page }) => {
	await page.goto('/fixture/tree/main/guide');
	await page.getByRole('link', { name: 'deep', exact: true }).click();
	await expect(page).toHaveURL('/fixture/tree/main/guide/deep');
	await page.getByRole('link', { name: 'er', exact: true }).click();
	await page.getByRole('link', { name: 'still', exact: true }).click();
	await page.getByRole('link', { name: 'file.txt' }).click();
	await expect(page).toHaveURL('/fixture/blob/main/guide/deep/er/still/file.txt');
	await expect(page.locator('main')).toContainText('A file four directories down.');

	// The trail of the path leads back to each folder.
	await page.locator('nav.trail').getByRole('link', { name: 'guide' }).click();
	await expect(page).toHaveURL('/fixture/tree/main/guide');
	await page.getByRole('link', { name: /parent folder/ }).click();
	await expect(page).toHaveURL('/fixture/tree/main');
});

test('names that hold markup, percent signs, hashes and the names of views are paths like others', async ({
	page
}) => {
	const seen = watch(page);
	await page.goto('/fixture/tree/main/hostile');
	// A slash in a name makes a folder: `<script>alert(1)<` holds `script>.md`.
	await page.getByRole('link', { name: '<script>alert(1)<', exact: true }).click();
	await page.getByRole('link', { name: 'script>.md' }).click();
	await expect(page).toHaveURL(
		'/fixture/blob/main/hostile/%3Cscript%3Ealert%281%29%3C/script%3E.md'
	);
	await expect(page.locator('main')).toContainText('A name with a script.');
	await page.goto('/fixture/tree/main/hostile');
	await page.getByRole('link', { name: '"quote" & <b>bold<', exact: true }).click();
	await expect(page.getByRole('link', { name: 'b>.txt' })).toBeVisible();
	await page.goto('/fixture/tree/main/hostile');

	await page.getByRole('link', { name: '100% #hash ?query.txt' }).click();
	await expect(page.locator('main')).toContainText('Percent, hash and question mark in a name.');

	await page.goto('/fixture/tree/main/hostile');
	await page.getByRole('link', { name: 'ünïcødé ☃.txt' }).click();
	await expect(page.locator('main')).toContainText('Unicode in a name: ünïcødé ☃');

	await page.goto('/fixture/tree/main/hostile/tree/blob');
	await page.getByRole('link', { name: 'log', exact: true }).click();
	await expect(page).toHaveURL('/fixture/blob/main/hostile/tree/blob/log');
	await expect(page.locator('main')).toContainText('A path made of the names of views.');

	await expectInert(page, seen);
});

test('a folder at an older revision shows what it held then', async ({ page }) => {
	await page.goto('/fixture/tree/tag%23v0.1');
	const listing = page.locator('table.listing');
	await expect(listing.getByRole('link', { name: 'LICENSE' })).toBeVisible();
	await expect(listing.getByRole('link', { name: 'guide', exact: true })).toHaveCount(0);
	await expect(page.locator('main')).toContainText('Start the fixture');
});

test('a file asked for as a folder is shown as a file, and the other way round', async ({
	page
}) => {
	await page.goto('/fixture/tree/main/README.md');
	await expect(page).toHaveURL('/fixture/blob/main/README.md');
	await page.goto('/fixture/blob/main/src');
	await expect(page).toHaveURL('/fixture/tree/main/src');
});

test('a path the revision lacks is not found', async ({ page }) => {
	const response = await page.goto('/fixture/tree/main/no/such/folder');
	expect(response?.status()).toBe(404);
});

test('a path that climbs out of the repository is refused', async ({ request }) => {
	const response = await request.get('/fixture/tree/main/%2E%2E/secret');
	expect(response.status()).toBe(404);
});

test('a folder larger than a page is listed a page at a time', async ({ page }) => {
	await page.goto('/fixture/tree/main/notes');
	const files = page.locator('table.listing tr').filter({ hasText: /note-\d{4}\.txt/ });
	await expect(files).toHaveCount(1000);
	await expect(files.last()).toContainText('note-0999.txt');
	await page.getByRole('link', { name: 'More entries' }).click();
	await expect(page).toHaveURL('/fixture/tree/main/notes?after=note-0999.txt');
	await expect(files).toHaveCount(1);
	await expect(files.first()).toContainText('note-1000.txt');
	await page.getByRole('link', { name: 'Back to the first ones' }).click();
	await expect(page).toHaveURL('/fixture/tree/main/notes');
});
