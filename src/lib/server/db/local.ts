import { mkdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import type { Logger } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './index.ts';
import * as schema from './schema.ts';
import { fillWithMadeUpEvents } from './made-up-events.ts';
import { fillWithMadeUpPosts } from './made-up.ts';

/**
 * The real PostgreSQL takes a date as text only, which a column makes of it by itself and `sql` does
 * not. This one takes both: without this, nobody hears of it before the checks of a pull request.
 */
const logger: Logger = {
	logQuery(query, params) {
		if (params.some((one) => one instanceof Date)) throw new TypeError(`A date as it is: ${query}`);
	}
};

/**
 * The database of a PC and of the tests: a small Postgres inside the app, with made-up posts and events.
 * `folder` is where it is kept, or `memory://` to forget it when the app stops.
 */
export async function openLocal(folder: string): Promise<Database> {
	if (!folder.startsWith('memory://')) await mkdir(folder, { recursive: true });
	const client = await PGlite.create(folder);
	const db = drizzle(client, { schema, logger });
	await migrate(db, { migrationsFolder: schema.MIGRATIONS });
	await fillWithMadeUpPosts(db);
	await fillWithMadeUpEvents(db);
	return db;
}
