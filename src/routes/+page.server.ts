import { fail, redirect } from '@sveltejs/kit';
import { config } from '#lib/server/config.ts';
import { changesetView, defaultRevision } from '#lib/server/pages.ts';
import { clients, failure } from '#lib/server/urd.ts';
import { fromHex } from '#lib/hex.ts';
import type { ChangesetView } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

/** What the list shows of a repository: its latest changeset, or why it has none. */
interface Latest {
	rev: string | null;
	changeset: ChangesetView | null;
	problem: string | null;
}

async function latest(repo: string): Promise<Latest> {
	const c = clients(repo);
	try {
		const start = await defaultRevision(c);
		if (!start) return { rev: null, changeset: null, problem: null };
		const answer = await c.view.changesets({ ids: [fromHex(start.id) ?? new Uint8Array()] });
		const found = answer.changesets[0]?.changeset;
		return { rev: start.rev, changeset: found ? changesetView(found) : null, problem: null };
	} catch (error) {
		return { rev: null, changeset: null, problem: failure(error, repo).message };
	}
}

export const load: PageServerLoad = async () => {
	const repositories = config().repositories;
	const found = await Promise.all(repositories.map((r) => latest(r.name)));
	return {
		repositories: repositories.map((r, i) => ({ ...r, ...found[i] }))
	};
};

export const actions: Actions = {
	/** Keeps the colour scheme a person chose, for a year, and goes back where they were. */
	theme: async ({ request, cookies, url }) => {
		const form = await request.formData();
		const theme = form.get('theme');
		const back = form.get('back');
		if (theme !== 'light' && theme !== 'dark' && theme !== 'system') {
			return fail(400, { message: 'Choose system, light or dark.' });
		}
		if (theme === 'system') {
			cookies.delete('theme', { path: '/' });
		} else {
			cookies.set('theme', theme, {
				path: '/',
				maxAge: 365 * 86400,
				sameSite: 'lax',
				httpOnly: true,
				secure: url.protocol === 'https:'
			});
		}
		// Only a path of this site: never `//elsewhere`.
		const target =
			typeof back === 'string' &&
			back.startsWith('/') &&
			!back.startsWith('//') &&
			!back.startsWith('/\\')
				? back
				: '/';
		redirect(303, target);
	}
};
