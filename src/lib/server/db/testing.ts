import postgres from 'postgres';
import type { Database } from './index.ts';
import { openLocal } from './local.ts';
import { fillWithMadeUpPosts } from './made-up.ts';
import { openServer } from './server.ts';

/**
 * A database with the made-up posts, new for each test file: in memory on a PC, and on a real
 * PostgreSQL when TEST_DATABASE_URL names one, as the checks of a pull request do.
 */
export async function openForTests(): Promise<Database> {
	const url = process.env.TEST_DATABASE_URL;
	if (!url) return openLocal('memory://');
	// Test files run at the same time, each in a process with a number of its own.
	const name = `hub_test_${process.env.VITEST_POOL_ID ?? '1'}`;
	const server = postgres(url, { max: 1, onnotice: () => {} });
	await server`drop database if exists ${server(name)} with (force)`;
	await server`create database ${server(name)}`;
	await server.end();
	const own = new URL(url);
	own.pathname = name;
	const db = await openServer(own.href);
	await fillWithMadeUpPosts(db);
	return db;
}
