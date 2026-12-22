import type { Locale } from '#lib/i18n/index.ts';
import type { Person } from '#lib/server/sign-in/sessions.ts';

declare global {
	namespace App {
		interface Locals {
			locale: Locale;
			/** Nobody for a visitor. */
			person: Person | undefined;
		}
	}
}

export {};
