import { expect, test, type Page } from '@playwright/test';
import { expectInert, watch } from './helpers';

// The repository `regions` of the fixture has two regions: `secret`, which the forge's user
// does not read, and `shared`, which it reads. The contents of `secret` are marked with
// `SECRET-`: no page or answer of the forge may hold them.
const SECRET = /SECRET-(README|KEY)/;

/** Opens the changeset of `regions` whose summary is given, from the history. */
async function open(page: Page, summary: string) {
	await page.goto('/regions/log/main');
	await page.getByRole('link', { name: summary, exact: true }).click();
	await expect(page).toHaveURL(/\/regions\/changeset\/[0-9a-f]{64}$/);
}

test('a folder of a region the forge does not read is marked in its listing, and no other', async ({
	page
}) => {
	const seen = watch(page);
	await page.goto('/regions');
	const rows = page.locator('table.listing tr');
	const secret = rows.filter({ has: page.getByRole('link', { name: 'secret', exact: true }) });
	await expect(secret).toContainText('restricted region secret');
	await expect(secret).toContainText('3 files');
	const shared = rows.filter({ has: page.getByRole('link', { name: 'shared', exact: true }) });
	await expect(shared).toContainText('2 files');
	await expect(shared).not.toContainText('restricted');
	const notes = rows.filter({ has: page.getByRole('link', { name: 'notes.txt' }) });
	await expect(notes).not.toContainText('restricted');
	await expectInert(page, seen);
});

test('a restricted folder lists its files with their sizes, says why, and renders no README', async ({
	page
}) => {
	await page.goto('/regions/tree/main/secret');
	await expect(page.locator('main')).toContainText(
		'This folder is in the restricted region secret: the names and sizes of its files are shown, not their contents.'
	);
	const listing = page.locator('table.listing');
	for (const name of ['README.md', 'key.txt', 'logo.png']) {
		await expect(listing.getByRole('link', { name, exact: true })).toBeVisible();
	}
	const key = page.locator('table.listing tr').filter({ hasText: 'key.txt' });
	await expect(key).toContainText('49 B');
	await expect(page.locator('section.readme')).toHaveCount(0);
	expect(await page.content()).not.toMatch(SECRET);
});

test('a restricted file has a page that names its region, its size and id, without its contents', async ({
	page
}) => {
	const seen = watch(page);
	const response = await page.goto('/regions/blob/main/secret/key.txt');
	expect(response?.status()).toBe(200);
	const main = page.locator('main');
	await expect(main).toContainText('This file is in the restricted region secret:');
	await expect(main).toContainText('the forge does not read its contents.');
	await expect(main).toContainText(/Its contents' id is [0-9a-f]{64}\./);
	await expect(page.locator('.file header')).toContainText('49 B');
	await expect(page.locator('.code')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Raw' })).toHaveCount(0);
	await page.getByRole('link', { name: 'The folder of the region' }).click();
	await expect(page).toHaveURL('/regions/tree/main/secret');
	expect(await page.content()).not.toMatch(SECRET);
	await expectInert(page, seen);
});

test('a restricted image is not shown from its raw bytes', async ({ page }) => {
	await page.goto('/regions/blob/main/secret/logo.png');
	await expect(page.locator('main')).toContainText('This file is in the restricted region secret:');
	await expect(page.locator('main img')).toHaveCount(0);
});

test('the raw bytes of a restricted file are refused, never sent', async ({ request }) => {
	for (const path of ['secret/key.txt', 'secret/README.md', 'secret/logo.png']) {
		const raw = await request.get(`/regions/raw/main/${path}`);
		expect(raw.status(), path).toBe(403);
		const body = await raw.text();
		expect(body, path).toContain('restricted region secret');
		expect(body, path).not.toMatch(SECRET);
	}
});

test('a diff shows a restricted file as such, and the changes of the files the forge reads', async ({
	page
}) => {
	const seen = watch(page);
	await open(page, 'Change a public file and a file of each region');
	await expect(page.locator('section.file')).toHaveCount(3);
	const secret = page.locator('section.file').filter({ hasText: 'secret/key.txt' });
	await expect(secret).toContainText('In a restricted region: not shown.');
	await expect(secret).toContainText('file, 42 B before; file, 49 B after.');
	await expect(secret.locator('tr.a, tr.r')).toHaveCount(0);
	const shared = page.locator('section.file').filter({ hasText: 'shared/notes.md' });
	await expect(shared.locator('tr.a')).toContainText('SHARED-CHANGE: and this line.');
	const notes = page.locator('section.file').filter({ hasText: 'notes.txt' }).first();
	await expect(notes.locator('tr.a')).toContainText('PUBLIC-CHANGE');
	expect(await page.content()).not.toMatch(SECRET);
	await expectInert(page, seen);
});

test('the changeset that adds the files of the regions shows none of the restricted ones', async ({
	page
}) => {
	await open(page, 'Add the files of both regions');
	const files = page.locator('section.file');
	await expect(files).toHaveCount(5);
	await expect(files.filter({ hasText: 'In a restricted region: not shown.' })).toHaveCount(3);
	await expect(files.filter({ hasText: 'shared/README.md' })).toContainText(
		'The forge reads this folder.'
	);
	expect(await page.content()).not.toMatch(SECRET);
});

test('a file of a region the forge reads is shown as any other, with its raw bytes', async ({
	page,
	request
}) => {
	await page.goto('/regions/blob/main/shared/notes.md');
	await expect(page.locator('.code')).toContainText('SHARED-NOTES: the forge shows these.');
	await expect(page.locator('main')).not.toContainText('restricted');
	await expect(page.getByRole('link', { name: 'Raw' })).toHaveAttribute(
		'href',
		'/regions/raw/main/shared/notes.md'
	);
	const raw = await request.get('/regions/raw/main/shared/notes.md');
	expect(raw.status()).toBe(200);
	expect(await raw.text()).toContain('SHARED-CHANGE: and this line.');
});

test('a folder of a region the forge reads renders its README, and says nothing more', async ({
	page
}) => {
	await page.goto('/regions/tree/main/shared');
	await expect(page.locator('section.readme')).toContainText('The forge reads this folder.');
	await expect(page.locator('main')).not.toContainText('restricted');
});
