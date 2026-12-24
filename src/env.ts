import { building, dev } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: {
		description:
			'Where the database is. Without it, "npm run dev" uses a small local one filled with made-up posts.',
		schema: (value) => {
			if (!value && !dev && !building) {
				throw new Error('DATABASE_URL is required outside "npm run dev"');
			}
			return value ?? '';
		}
	},
	ORIGIN: {
		description:
			'The address of the hub, for the links it says in Second Life. Without it, "npm run dev" uses its own, and a built hub says no news there.',
		schema: (value) => value ?? (dev ? 'http://localhost:5173' : '')
	},
	WAY_OUT: {
		description:
			'The folder of the ways out to other sites, one file for each: server/units/aurora-hub-out@.socket. Without it, the hub reaches none of them.',
		schema: (value) => value ?? ''
	},
	KEY_FILE: {
		description:
			'The file that locks the secrets kept in the database: server/install.sh makes it. Without it, the hub keeps none.',
		schema: (value) => value ?? ''
	},
	BACKUPS: {
		description:
			'The folder where the server leaves the time of its last backups: server/backup.sh and server/away.sh. Without it, the hub says nothing of them.',
		schema: (value) => value ?? ''
	},
	SITE: {
		description:
			'"test" for the test site: it says so on every page, starts with made-up posts and asks search engines to stay away. "real", or nothing, for the real one, which starts closed: residents only read until a founder opens it.',
		schema: (value): 'test' | 'real' => {
			if (value === 'test') return 'test';
			if (!value || value === 'real') return 'real';
			throw new Error('SITE is "test" or "real"');
		}
	}
});
