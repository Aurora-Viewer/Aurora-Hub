import type { Done } from '#lib/board.ts';
import type { Locale } from '#lib/i18n/index.ts';
import type { Person } from '#lib/server/sign-in/sessions.ts';

declare global {
	namespace App {
		interface PageState {
			/** What was just done on the page before, for the next one to say it. */
			done?: Done;
		}
		/** What every page has: src/routes/+layout.server.ts. */
		interface PageData {
			person?: Omit<Person, 'id' | 'chatNews' | 'blocked'> | undefined;
		}
		interface Locals {
			locale: Locale;
			/** Nobody for a visitor. */
			person: Person | undefined;
		}
	}
}

export {};
