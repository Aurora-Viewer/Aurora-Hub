import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import type { Database } from './index.ts';
import * as schema from './schema.ts';

/** Opens a real PostgreSQL and applies the migrations it does not have yet. */
export async function openServer(url: string): Promise<Database> {
	const client = postgres(url, {
		// Its list of the database's own types would be asked for in the middle of a request. The hub
		// reads its columns through Drizzle, which knows them already.
		fetch_types: false,
		// Notices are not errors ("this table exists already"): they would only fill the log.
		onnotice: () => {}
	});
	// Left open, these connections would keep a hub that was asked to stop from ending.
	process.once('sveltekit:shutdown', () => void client.end({ timeout: 2 }));
	const db = drizzle(client, { schema });
	await migrate(db, { migrationsFolder: schema.MIGRATIONS });
	return db;
}
