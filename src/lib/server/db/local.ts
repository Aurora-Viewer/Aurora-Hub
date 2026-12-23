import { mkdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Database } from './index.ts';
import * as schema from './schema.ts';
import { fillWithMadeUpEvents } from './made-up-events.ts';
import { fillWithMadeUpPosts } from './made-up.ts';

/**
 * The database of a PC and of the tests: a small Postgres inside the app, with made-up posts and events.
 * `folder` is where it is kept, or `memory://` to forget it when the app stops.
 */
export async function openLocal(folder: string): Promise<Database> {
	if (!folder.startsWith('memory://')) await mkdir(folder, { recursive: true });
	const client = await PGlite.create(folder);
	const db = drizzle(client, { schema });
	await migrate(db, { migrationsFolder: schema.MIGRATIONS });
	await fillWithMadeUpPosts(db);
	await fillWithMadeUpEvents(db);
	return db;
}
