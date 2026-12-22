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
	SITE: {
		description:
			'"test" for the test site: it says so on every page, starts with made-up posts and asks search engines to stay away. "real", or nothing, for the real one.',
		schema: (value): 'test' | 'real' => {
			if (value === 'test') return 'test';
			if (!value || value === 'real') return 'real';
			throw new Error('SITE is "test" or "real"');
		}
	}
});
