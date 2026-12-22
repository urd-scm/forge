import { expect, test, type Page } from '@playwright/test';
import { expectInert, watch } from './helpers';

/** Opens the changeset of the fixture whose summary is given, from the history. */
async function open(page: Page, summary: string, path = '') {
	await page.goto(`/fixture/log/main/${path}`);
	await page.getByRole('link', { name: summary, exact: true }).click();
	await expect(page).toHaveURL(/\/fixture\/changeset\/[0-9a-f]{64}$/);
}

test('a changeset of fifty files shows each file with its changes', async ({ page }) => {
	await open(page, 'Change all fifty modules', 'many');
	await expect(page.locator('main')).toContainText('50 files changed');
	await expect(page.locator('section.file')).toHaveCount(50);
	await expect(page.locator('ol.toc > li')).toHaveCount(50);
	const first = page.locator('section.file').first();
	await expect(first).toContainText('many/module-00.ts');
	await expect(first.locator('tr.a').first()).toBeVisible();
	await expect(first.locator('tr.r').first()).toBeVisible();
	// The list of files leads to each file's changes.
	await page.locator('ol.toc').getByRole('link', { name: 'many/module-49.ts' }).click();
	await expect(page).toHaveURL(/#/);
	await expect(page.locator('section.file:target')).toContainText('many/module-49.ts');
	await expect(page.locator('main')).toContainText('A page compares up to');
});

test('a changeset says what happened to each file', async ({ page }) => {
	await open(page, 'Rename the introduction, drop the license, make main executable', 'guide');
	const toc = page.locator('ol.toc');
	await expect(toc.locator('li').filter({ hasText: 'LICENSE' })).toContainText('removed');
	await expect(toc.locator('li').filter({ hasText: 'guide/introduction.md' })).toContainText(
		'added'
	);
	await expect(toc.locator('li').filter({ hasText: 'src/main.rs' })).toContainText(
		'now executable'
	);
	await expect(toc.locator('li').filter({ hasText: 'src/lib.rs' })).toContainText('modified');
});

test('a changeset names its author, time, message and parent, and links them', async ({ page }) => {
	await open(page, 'Add a guide', 'guide');
	const head = page.locator('article.changeset');
	await expect(head).toContainText('Ada Writer');
	await expect(head).toContainText('ada@example.com');
	await expect(head).toContainText('2026-01-05');
	await head.locator('a.mono').first().click();
	await expect(page.getByRole('heading', { level: 2, name: 'Start the fixture' })).toBeVisible();
	await expect(page.locator('main')).toContainText('Its README holds hostile Markdown on purpose.');
	await page.getByRole('link', { name: 'Browse the files at this changeset' }).click();
	await expect(page).toHaveURL(/\/fixture\/tree\/[0-9a-f]{64}$/);
	await expect(page.getByRole('link', { name: 'LICENSE', exact: true })).toBeVisible();
});

test('a merge is compared with its first parent, and names both', async ({ page }) => {
	await open(page, 'Merge the feature', 'feature.txt');
	await expect(page.locator('article.changeset')).toContainText('(first)');
	await expect(page.locator('ol.toc, section.file').first()).toContainText('feature.txt');
});

test('binary and large files are named in a diff, with the reason they are not shown', async ({
	page
}) => {
	await open(page, 'Add binary, large and long files', 'assets');
	const bin = page.locator('section.file').filter({ hasText: 'assets/blob.bin' });
	await expect(bin).toContainText('Binary file, not shown.');
	const large = page.locator('section.file').filter({ hasText: 'assets/large.txt' });
	await expect(large).toContainText('larger than 1.0 MiB');
});

test('a hostile message and author are shown as text', async ({ page }) => {
	const seen = watch(page);
	await open(page, '<script>alert("message")</script> Add hostile names', 'hostile');
	await expect(page.locator('article.changeset')).toContainText('Mallory "&" O\'Hara');
	await expect(page.locator('article.changeset')).toContainText('<img src=x onerror=alert(1)>');
	await expectInert(page, seen);
});

test('a changeset named by a prefix of its id is sent to its full id', async ({ page }) => {
	await open(page, 'Add a guide', 'guide');
	const full = new URL(page.url()).pathname.split('/').pop() ?? '';
	await page.goto(`/fixture/changeset/${full.slice(0, 12)}`);
	await expect(page).toHaveURL(`/fixture/changeset/${full}`);
	await page.goto('/fixture/changeset/main');
	await expect(page.locator('article.changeset h2').first()).toHaveText(
		'Point the README at the guide that moved'
	);
});

test('a changeset the repository lacks is not found', async ({ page }) => {
	const response = await page.goto(`/fixture/changeset/${'0'.repeat(64)}`);
	expect(response?.status()).toBe(404);
	await expect(page.locator('main')).toContainText("No changeset's id starts with 0000");
});

test('a changeset of more files than a page holds shows them a page at a time', async ({
	page
}) => {
	await open(page, 'Add a thousand and one notes', 'notes');
	await expect(page.locator('main')).toContainText('1,001 files changed');
	const files = page.locator('section.file');
	await expect(files).toHaveCount(100);
	await expect(files.first()).toContainText('notes/note-0000.txt');
	await page.getByRole('link', { name: 'Next files' }).click();
	await expect(page).toHaveURL(/\?after=/);
	await expect(files.first()).toContainText('notes/note-0100.txt');
	await page.getByRole('link', { name: 'Back to the first files' }).click();
	await expect(files.first()).toContainText('notes/note-0000.txt');
});
