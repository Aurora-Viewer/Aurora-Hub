import { fail, redirect } from '@sveltejs/kit';
import { readTitle } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { MOST_OPEN, readTopic } from '#lib/requests.ts';
import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import { isFull, openRequest, readMessage, written } from '#lib/server/requests.ts';
import { isReadOnly } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';

// Writing to the team in private (docs/SPEC.md, section 9): neither a problem nor an idea.

export const load: PageServerLoad = async (event) => {
	const { id } = signedIn(event, 'contact');
	const { searchParams } = event.url;
	return {
		topic: readTopic(searchParams.get('topic')),
		subject: readTitle(searchParams.get('subject') ?? ''),
		full: (await isFull(await database(), id)) ? MOST_OPEN : undefined
	};
};

export const actions: Actions = {
	default: async (event) => {
		const person = signedIn(event, 'contact');
		const { id } = person;
		const form = await event.request.formData();
		const topic = readTopic(typed(form, 'topic'));
		const subject = readTitle(typed(form, 'subject'));
		const sent = { topic, subject, text: typed(form, 'body') };
		if (await isReadOnly(await database(), person)) {
			return fail(403, { ...sent, why: 'read-only' as const });
		}
		if (!topic) return fail(400, { ...sent, why: 'no-topic' as const });
		if (!subject) return fail(400, { ...sent, why: 'no-subject' as const });
		const read = await readMessage(form, id);
		if ('why' in read) return fail(400, { ...sent, ...read });
		const db = await database();
		// Before the limit: what is not written does not count.
		if (await isFull(db, id)) return fail(409, { ...sent, why: 'full' as const });
		const wait = written.take(id);
		if (wait) return fail(429, { ...sent, why: 'too-many' as const, ...wait });
		const request = { topic, subject, body: read.body };
		const made = await openRequest(db, id, request, read.pictures);
		if (!made) return fail(409, { ...sent, why: 'full' as const });
		redirect(303, `/requests/${String(made)}`);
	}
};
