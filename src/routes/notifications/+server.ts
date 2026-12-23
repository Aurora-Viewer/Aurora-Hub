import { error, json } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { markAllRead, markRead } from '#lib/server/bell.ts';
import { database } from '#lib/server/db/index.ts';
import { markFeedRead } from '#lib/server/feed.ts';
import { markRequestRead } from '#lib/server/requests.ts';
import { markPullsRead } from '#lib/server/reviews.ts';
import { markTaskRead } from '#lib/server/task-news.ts';
import { markTestRead } from '#lib/server/test-news.ts';
import type { RequestHandler } from './$types';

const MARK = {
	post: markRead,
	request: markRequestRead,
	task: markTaskRead,
	feed: markFeedRead,
	test: markTestRead
};

/** Someone read something of their bell, or everything in it: src/lib/read.ts. */
export const POST: RequestHandler = async ({ locals, request }) => {
	const { person } = locals;
	if (!person) error(401, 'Not signed in');
	const form = await request.formData();
	const typedAt = typed(form, 'at');
	const at = typedAt ? new Date(typedAt) : null;
	// Nobody has read what is still to come.
	const seen = at && new Date(Math.min(at.getTime(), Date.now()));
	if (seen && Number.isNaN(seen.getTime())) error(400, 'Not a date');

	const db = await database();
	if (seen && form.has('pulls')) {
		await markPullsRead(db, person.id, seen);
		return json({ before: null });
	}
	const one = (['post', 'request', 'task', 'feed', 'test'] as const).find((name) => form.has(name));
	if (!one) return json({ before: await markAllRead(db, person.id, seen) });
	const id = Number(typed(form, one));
	if (!seen || !Number.isInteger(id) || id < 1 || id >= 2 ** 31) error(400, 'Not a number');
	await MARK[one](db, person.id, id, seen);
	return json({ before: null });
};
