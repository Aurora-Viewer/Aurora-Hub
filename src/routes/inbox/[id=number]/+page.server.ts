import { error, fail } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { readTopic, type RequestDone } from '#lib/requests.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import {
	closeRequest,
	leaveRequest,
	readForTeam,
	readMessage,
	reopenRequest,
	say,
	setTopic,
	takeRequest
} from '#lib/server/requests.ts';
import { readSavedReplies } from '#lib/server/saved-replies.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { id } = allowed(event, 'requests');
	const db = await database();
	// Before anything is read: what comes meanwhile is still news.
	const now = new Date();
	const [request, replies] = await Promise.all([
		readForTeam(db, id, event.params.id, now),
		readSavedReplies(db)
	]);
	if (!request) error(404, 'No such request');
	return { request, replies, now };
};

const did = (done: RequestDone) => ({ done });
/** Someone else was faster, or it is not theirs to open. */
const answer = (went: boolean, done: RequestDone) =>
	went ? did(done) : fail(409, { why: 'changed' as const });

export const actions: Actions = {
	say: async (event) => {
		const { id } = allowed(event, 'requests');
		const form = await event.request.formData();
		const read = await readMessage(form, id);
		const note = typed(form, 'as') === 'note';
		// It stays a note: it must not come back as an answer.
		if ('why' in read) return fail(400, { ...read, note });
		const { body, pictures } = read;
		const party = { id, team: true };
		const went = await say(await database(), party, event.params.id, { body, note }, pictures);
		if (went !== 'done') error(404, 'No such request');
		return did(note ? 'noted' : 'sent');
	},

	take: async (event) => {
		const { id } = allowed(event, 'requests');
		const over = typed(await event.request.formData(), 'over') === 'yes';
		return answer(await takeRequest(await database(), id, event.params.id, over), 'taken');
	},

	leave: async (event) => {
		const { id } = allowed(event, 'requests');
		return answer(await leaveRequest(await database(), id, event.params.id), 'left');
	},

	topic: async (event) => {
		const { id } = allowed(event, 'requests');
		const topic = readTopic(typed(await event.request.formData(), 'topic'));
		if (!topic) error(400, 'Not a topic');
		return answer(await setTopic(await database(), id, event.params.id, topic), 'moved');
	},

	close: async (event) => {
		const { id } = allowed(event, 'requests');
		const party = { id, team: true };
		return answer(await closeRequest(await database(), party, event.params.id), 'closed');
	},

	reopen: async (event) => {
		const { id } = allowed(event, 'requests');
		const party = { id, team: true };
		return answer(await reopenRequest(await database(), party, event.params.id), 'reopened');
	}
};
