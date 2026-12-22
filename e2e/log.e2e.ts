import { expect, test } from '@playwright/test';

test('a history is shown a page at a time, newest first, and pages on to the start', async ({
	page
}) => {
	await page.goto('/fixture/log/main');
	const entries = page.locator('ol.rail > li');
	await expect(entries).toHaveCount(50);
	await expect(entries.first()).toContainText('Point the README at the guide that moved');
	await expect(entries.last()).toContainText('Count to 72');

	await page.getByRole('link', { name: 'Older changes' }).click();
	await expect(page).toHaveURL(/\/fixture\/log\/main\?page=/);
	await expect(entries).toHaveCount(50);
	await expect(entries.first()).toContainText('Count to 71');

	await page.getByRole('link', { name: 'Older changes' }).click();
	await expect(entries.last()).toContainText('Start the fixture');
	await expect(entries).toHaveCount(34);
	await expect(page.locator('main')).toContainText('The start of this history.');
	await expect(page.getByRole('link', { name: 'Older changes' })).toHaveCount(0);

	await page.getByRole('link', { name: 'Back to the latest changes' }).click();
	await expect(page).toHaveURL('/fixture/log/main');
});

test('a merge is marked as one, a root as one', async ({ page }) => {
	await page.goto('/fixture/log/main/feature.txt');
	const merge = page.locator('ol.rail > li').filter({ hasText: 'Merge the feature' });
	await expect(merge).toHaveClass(/merge/);
	await page.goto('/fixture/log/main/LICENSE');
	await expect(page.locator('main')).toContainText('Start the fixture');
});

test('the history of a path holds only the changesets that changed it', async ({ page }) => {
	await page.goto('/fixture/log/main/src/main.rs');
	const entries = page.locator('ol.rail > li');
	await expect(entries.first()).toContainText('Change main while the feature is made');
	await expect(entries.filter({ hasText: 'Count to' })).toHaveCount(0);
	await expect(entries.filter({ hasText: 'Start the fixture' })).toHaveCount(1);
});

test('the history of a folder is reached from the folder', async ({ page }) => {
	await page.goto('/fixture/tree/main/guide');
	await page.getByRole('link', { name: 'History of this folder' }).click();
	await expect(page).toHaveURL('/fixture/log/main/guide');
	await expect(page.locator('ol.rail > li').first()).toContainText(
		'Rename the introduction, drop the license, make main executable'
	);
});

test('an entry of the history leads to its changeset', async ({ page }) => {
	await page.goto('/fixture/log/main');
	await page.getByRole('link', { name: 'Count to 120' }).click();
	await expect(page).toHaveURL(/\/fixture\/changeset\/[0-9a-f]{64}$/);
	await expect(page.getByRole('heading', { level: 2, name: 'Count to 120' })).toBeVisible();
});

test('a page cursor that is not one is refused', async ({ request }) => {
	const response = await request.get('/fixture/log/main?page=not-a-cursor');
	expect(response.status()).toBe(400);
});
