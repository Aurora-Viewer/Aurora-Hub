import { version } from '$app/env';
import { sql } from 'drizzle-orm';
import { json } from '@sveltejs/kit';
import { database } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

/** What the server asks to know whether this version works: the hub answers, and so does its database. */
export const GET: RequestHandler = async () => {
	const db = await database();
	await db.execute(sql`select 1`);
	return json({ version }, { headers: { 'cache-control': 'no-store' } });
};
