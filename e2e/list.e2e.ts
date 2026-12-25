import { expect, test } from '@playwright/test';
import { expectInert, watch } from './helpers';

test('the repositories of the configuration are listed, each with its latest change', async ({
	page
}) => {
	const seen = watch(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Repositories');

	const items = page.locator('ul.repos > li');
	await expect(items).toHaveCount(5);
	await expect(items.nth(0)).toContainText('fixture');
	await expect(items.nth(0)).toContainText('Point the README at the guide that moved');
	await expect(items.nth(1)).toContainText('The same history, under a name with a slash');
	await expect(items.nth(2)).toContainText('No history yet.');
	await expect(items.nth(3)).toContainText('Change a public file and a file of each region');
	await expect(items.nth(4)).toContainText('The server has no repository named missing.');
	await expectInert(page, seen);
});

test('a repository of the list leads to its page, a name with a slash included', async ({
	page
}) => {
	await page.goto('/');
	await page.locator('ul.repos > li').nth(1).getByRole('link').first().click();
	await expect(page).toHaveURL('/team/app');
	await expect(page.getByRole('heading', { level: 1 }).first()).toContainText('team');
	await expect(page.getByRole('heading', { level: 1 }).first()).toContainText('app');
});

test('the colours follow the system until the reader picks some, without a script', async ({
	page
}) => {
	await page.goto('/fixture');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'system');
	await page.getByRole('button', { name: 'Dark' }).click();
	await expect(page).toHaveURL('/fixture');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.getByRole('button', { name: 'System' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'system');
});

test('a theme form cannot send the reader to another site', async ({ request }) => {
	const response = await request.post('/?/theme', {
		form: { theme: 'light', back: 'https://evil.example/' },
		headers: { origin: 'http://127.0.0.1:4180', accept: 'text/html' },
		maxRedirects: 0
	});
	expect(response.status()).toBe(303);
	expect(response.headers()['location']).toBe('/');
});
