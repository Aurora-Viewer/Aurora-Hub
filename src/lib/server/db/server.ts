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
	const db = drizzle(client, { schema });
	await migrate(db, { migrationsFolder: schema.MIGRATIONS });
	return db;
}
