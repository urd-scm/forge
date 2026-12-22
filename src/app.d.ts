// Types SvelteKit reads for the whole app.
declare global {
	namespace App {
		interface Locals {
			/** The colour scheme a person chose, or none to follow their system. */
			theme: 'light' | 'dark' | null;
		}
	}
}

export {};
