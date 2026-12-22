import { config } from '#lib/server/config.ts';
import type { LayoutServerLoad } from './$types';

// Pages are rendered on the server and need no script: none is sent.
export const csr = false;

export const load: LayoutServerLoad = ({ locals }) => ({
	theme: locals.theme,
	repositories: config().repositories
});
