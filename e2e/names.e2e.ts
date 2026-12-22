import { expect, test } from '@playwright/test';

test('refs are listed with their changesets, and lead to their files and history', async ({
	page
}) => {
	await page.goto('/fixture/refs');
	const rows = page.locator('table.names tbody tr');
	await expect(rows).toHaveCount(3);
	const feature = rows.filter({ hasText: 'feature/nested-name' });
	await expect(feature).toContainText('Finish the feature');
	await feature.getByRole('link', { name: 'feature/nested-name' }).click();
	await expect(page).toHaveURL('/fixture/tree/feature%2Fnested-name');
	await expect(page.locator('main')).toContainText('Finish the feature');

	await page.goto('/fixture/refs');
	await rows
		.filter({ has: page.getByRole('link', { name: 'main', exact: true }) })
		.getByRole('link', { name: 'history' })
		.click();
	await expect(page).toHaveURL('/fixture/log/main');
});

test('tags are listed with the changesets they name', async ({ page }) => {
	await page.goto('/fixture/tags');
	const rows = page.locator('table.names tbody tr');
	await expect(rows).toHaveCount(3);
	await expect(rows.filter({ hasText: 'v1.0' })).toContainText('Count to 120');
	await expect(rows.filter({ hasText: 'v0.1' })).toContainText('Start the fixture');
	await rows.filter({ hasText: 'v0.1' }).getByRole('link', { name: 'v0.1' }).click();
	await expect(page).toHaveURL('/fixture/tree/tag%23v0.1');
	await expect(page.getByRole('link', { name: 'LICENSE', exact: true })).toBeVisible();
});

test('a repository without history has neither refs nor tags', async ({ page }) => {
	await page.goto('/empty/refs');
	await expect(page.locator('main')).toContainText('No ref yet.');
	await page.goto('/empty/tags');
	await expect(page.locator('main')).toContainText('No tag yet.');
});
