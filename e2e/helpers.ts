import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

/** The token `e2e/forge.config.json` reads with, which the fixture mints: no response may carry it. */
export const TOKEN = readFileSync(
	new URL('../.fixture/forge.token', import.meta.url),
	'utf8'
).trim();

/** What a page did that it must not: dialogs opened, errors thrown, policies broken. */
export interface Watch {
	dialogs: string[];
	errors: string[];
	violations: string[];
}

/**
 * Watches a page for anything that would show hostile content running: a dialog (each is
 * dismissed), an error, a message of the browser about the page's policy.
 */
export function watch(page: Page): Watch {
	const seen: Watch = { dialogs: [], errors: [], violations: [] };
	page.on('dialog', (dialog) => {
		seen.dialogs.push(dialog.message());
		void dialog.dismiss();
	});
	page.on('pageerror', (error) => seen.errors.push(String(error)));
	page.on('console', (message) => {
		if (/Content Security Policy|violates/i.test(message.text())) {
			seen.violations.push(message.text());
		}
	});
	return seen;
}

/** Checks the page holds nothing that runs: no script, handler, frame or script link. */
export async function expectInert(page: Page, seen: Watch) {
	expect(await page.locator('script').count()).toBe(0);
	expect(await page.locator('iframe, object, embed').count()).toBe(0);
	const handlers = await page.evaluate(() =>
		[...document.querySelectorAll('*')].flatMap((element) =>
			[...element.attributes].filter((a) => a.name.startsWith('on')).map((a) => a.name)
		)
	);
	expect(handlers).toEqual([]);
	const scriptLinks = await page.evaluate(() =>
		[...document.querySelectorAll('[href], [src]')]
			.map((element) => element.getAttribute('href') ?? element.getAttribute('src') ?? '')
			.filter((link) => /^\s*(javascript|vbscript|data:text\/html)/i.test(link))
	);
	expect(scriptLinks).toEqual([]);
	expect(seen.dialogs).toEqual([]);
	expect(seen.errors).toEqual([]);
	expect(seen.violations).toEqual([]);
}

/** The id of a revision in the fixture's git history. */
export function gitId(revision: string): string {
	return execFileSync('git', ['-C', '.fixture/source', 'rev-parse', `${revision}^{commit}`], {
		encoding: 'utf8'
	}).trim();
}

/** The path of the page a link of the main content leads to, found by its text. */
export async function hrefOf(page: Page, name: string | RegExp): Promise<string> {
	const href = await page
		.getByRole('link', { name, exact: typeof name === 'string' })
		.first()
		.getAttribute('href');
	if (href === null) throw new Error(`no link named ${String(name)}`);
	return href;
}
