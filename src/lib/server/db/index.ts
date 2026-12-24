import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { DATABASE_URL, SITE } from '$app/env/private';
import type * as schema from './schema.ts';

/** The hub's database, a real PostgreSQL or the small local one. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

async function open(): Promise<Database> {
	if (/^postgres(ql)?:\/\//.test(DATABASE_URL)) {
		const { openServer } = await import('./server.ts');
		const db = await openServer(DATABASE_URL);
		if (SITE === 'test') {
			// What people posted there stays.
			const { fillWithMadeUpPosts } = await import('./made-up.ts');
			await fillWithMadeUpPosts(db);
		} else {
			const { startClosed } = await import('../settings.ts');
			await startClosed(db);
		}
		return db;
	}
	// False in a built hub, where the build then leaves the local database out.
	if (import.meta.env.DEV) {
		const { openLocal } = await import('./local.ts');
		return openLocal(DATABASE_URL || '.data/db');
	}
	throw new Error('DATABASE_URL has to start with postgres://');
}

// Kept outside the module: "npm run dev" loads the module again after each change to it, and two
// programs must never open the same local database.
const kept = globalThis as typeof globalThis & { auroraHubDatabase?: Promise<Database> };

/** The database, opened and brought up to date at the first call. */
export function database(): Promise<Database> {
	return (kept.auroraHubDatabase ??= open());
}
