import { error, fail } from '@sveltejs/kit';
import type { RequestDone } from '#lib/requests.ts';
import { database } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/guard.ts';
import {
	closeRequest,
	readMessage,
	readMyRequest,
	reopenRequest,
	say,
	written
} from '#lib/server/requests.ts';
import { isReadOnly } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id } = signedIn(event);
	// Before anything is read: what comes meanwhile is still news.
	const now = new Date();
	const request = await readMyRequest(await database(), id, event.params.id, now);
	// The same answer for one that is someone else's: it tells nothing.
	if (!request) error(404, 'No such request');
	return { request, now };
};

const did = (done: RequestDone) => ({ done });
const answer = (went: boolean, done: RequestDone) =>
	went ? did(done) : fail(409, { why: 'changed' as const });

/** The page was open before the hub became read-only. */
const readOnly = (text?: string) => fail(403, { text, why: 'read-only' as const });

export const actions: Actions = {
	say: async (event) => {
		const person = signedIn(event);
		const { id } = person;
		const read = await readMessage(await event.request.formData(), id);
		if ('why' in read) return fail(400, read);
		const { body, pictures } = read;
		if (await isReadOnly(await database(), person)) return readOnly(body);
		const wait = written.take(id);
		if (wait) return fail(429, { text: body, why: 'too-many' as const, ...wait });
		const party = { id, team: false };
		const went = await say(await database(), party, event.params.id, { body }, pictures);
		if (went === 'gone') error(404, 'No such request');
		return went === 'done' ? did('sent') : fail(409, { text: body, why: 'changed' as const });
	},

	close: async (event) => {
		const person = signedIn(event);
		if (await isReadOnly(await database(), person)) return readOnly();
		const party = { id: person.id, team: false };
		return answer(await closeRequest(await database(), party, event.params.id), 'closed');
	},

	reopen: async (event) => {
		const person = signedIn(event);
		if (await isReadOnly(await database(), person)) return readOnly();
		const party = { id: person.id, team: false };
		return answer(await reopenRequest(await database(), party, event.params.id), 'reopened');
	}
};
