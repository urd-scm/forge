// Types SvelteKit reads for the whole app.
declare global {
	namespace App {
		interface Error {
			message: string;
			/** What would help, for a person. */
			hint?: string;
			/** Pages the reader may have meant, for a revision that names several. */
			choices?: { label: string; href: string }[];
		}
		interface Locals {
			/** The colour scheme a person chose, or none to follow their system. */
			theme: 'light' | 'dark' | null;
		}
	}
}

export {};
