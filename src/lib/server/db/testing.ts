import type { Database } from './index.ts';
import { openLocal } from './local.ts';
import { fillWithMadeUpPosts } from './made-up.ts';
import { openServer } from './server.ts';

/**
 * A database with the made-up posts, for the tests: in memory on a PC, and a real PostgreSQL when
 * TEST_DATABASE_URL names one, as the checks of a pull request do. Never a database that matters.
 */
export async function openForTests(): Promise<Database> {
	const url = process.env.TEST_DATABASE_URL;
	if (!url) return openLocal('memory://');
	const db = await openServer(url);
	await fillWithMadeUpPosts(db);
	return db;
}
