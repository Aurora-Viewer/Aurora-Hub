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
	}
});
