import { error, json } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { markAllRead, markRead } from '#lib/server/bell.ts';
import { database } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

/** Someone read a post, or everything in their bell: src/lib/read.ts. */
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
	if (!form.has('post')) return json({ before: await markAllRead(db, person.id, seen) });
	const post = Number(typed(form, 'post'));
	if (!seen || !Number.isInteger(post) || post < 1 || post >= 2 ** 31) error(400, 'Not a post');
	await markRead(db, person.id, post, seen);
	return json({ before: null });
};
