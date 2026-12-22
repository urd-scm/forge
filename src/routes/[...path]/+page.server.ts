import { error } from '@sveltejs/kit';
import { parseLocation } from '#lib/paths.ts';
import { config } from '#lib/server/config.ts';
import { blob, changeset, go, home, log, refs, tags, tree } from '#lib/server/pages.ts';
import type { PageServerLoad } from './$types';

/**
 * Every page of a repository. Its URL is read by the forge's own grammar, not by the
 * router: a repository's name may hold slashes, and a path may hold names like `tree`.
 */
export const load: PageServerLoad = async ({ url }) => {
	const repositories = config().repositories;
	const location = parseLocation(
		url.pathname,
		repositories.map((r) => r.name)
	);
	if (!location) error(404, { message: 'There is no page here.' });
	const description = repositories.find((r) => r.name === location.repo)?.description ?? '';
	const after = url.searchParams.get('after');
	const now = Date.now() / 1000;
	switch (location.view) {
		case 'home':
			return { description, now, page: await home(location.repo) };
		case 'tree':
			return { description, now, page: await tree(location, after) };
		case 'blob':
			return { description, now, page: await blob(location) };
		case 'log':
			return { description, now, page: await log(location, url.searchParams.get('page')) };
		case 'changeset':
			return { description, now, page: await changeset(location, after) };
		case 'refs':
			return { description, now, page: await refs(location.repo, after) };
		case 'tags':
			return { description, now, page: await tags(location.repo, after) };
		case 'go':
			return go(location.repo, url.searchParams);
		default:
			// Raw bytes are served before the router (see hooks.server.ts).
			error(404, { message: 'There is no page here.' });
	}
};
