import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { LONGEST_COMMENT, readTyped } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { readPlace } from '#lib/server/github/connection.ts';
import { allowed, signedIn } from '#lib/server/guard.ts';
import { HourlyLimit } from '#lib/server/limit.ts';
import { readPictures } from '#lib/server/pictures.ts';
import { moveTask } from '#lib/server/tasks.ts';
import { answerTest, closeTest, readTest, removeTest } from '#lib/server/tests.ts';
import { pullAddress } from '#lib/pulls.ts';
import { readColumn } from '#lib/tasks.ts';
import { readVerdict, type TestDid } from '#lib/tests.ts';
import type { Actions, PageServerLoad, PageServerLoadEvent } from './$types';

type Event = RequestEvent<PageServerLoadEvent['params']>;

/** Answers one person sends, the changed ones too. */
const sent = new HourlyLimit(60);

export const load: PageServerLoad = async (event) => {
	const person = signedIn(event);
	// Before anything is read: what comes meanwhile is still news.
	const now = new Date();
	const db = await database();
	const test = await readTest(db, event.params.id, person);
	// One that does not ask for them is not there, for them.
	if (!test) error(404, 'No such test');
	const place = test.pull ? await readPlace(db) : undefined;
	return {
		test,
		pull: place && test.pull ? pullAddress(place.project, test.pull) : undefined,
		mayChange: can(person, 'create-tests'),
		now
	};
};

const did = (done: TestDid) => ({ done });
const stale = () => fail(409, { stale: true });

/** Closing a test, and opening it again. */
async function close(event: Event, wanted: boolean) {
	const person = allowed(event, 'create-tests');
	const done = await closeTest(await database(), person, event.params.id, wanted);
	return done ? did(wanted ? 'closed' : 'opened') : stale();
}

export const actions: Actions = {
	/** What they found. What was typed always comes back when it is not kept. */
	answer: async (event) => {
		const person = signedIn(event);
		const form = await event.request.formData();
		const verdict = readVerdict(typed(form, 'verdict'));
		const body = readTyped(typed(form, 'body'));
		const back = { verdict, text: body };
		if (!verdict) return fail(400, { ...back, why: 'verdict' as const });
		if (body.length > LONGEST_COMMENT) return fail(400, { ...back, why: 'long' as const });
		const pictures = await readPictures(form, person.id);
		if ('why' in pictures) return fail(400, { ...back, ...pictures });
		const wait = sent.take(person.id);
		if (wait) return fail(429, { ...back, why: 'too-many' as const, ...wait });
		const answer = { verdict, body, pictures, version: typed(form, 'version') };
		const done = await answerTest(await database(), person, event.params.id, answer);
		if (done === 'changed') return fail(409, { ...back, why: done });
		if (done !== 'done') error(done === 'gone' ? 404 : 403, 'Not possible');
		return did('answered');
	},

	close: (event) => close(event, true),
	open: (event) => close(event, false),

	/** The list says that it is gone, and can put it back. */
	remove: async (event) => {
		const person = allowed(event, 'create-tests');
		await removeTest(await database(), person, event.params.id);
		redirect(303, `/tests?removed=${String(event.params.id)}`);
	},

	/** It is all good: the task it was for is done. */
	move: async (event) => {
		const person = allowed(event, 'tasks');
		const from = readColumn(typed(await event.request.formData(), 'from'));
		const db = await database();
		const task = (await readTest(db, event.params.id, person))?.task;
		if (!task || !from) return stale();
		const done = await moveTask(db, person, task.id, { from, to: 'done' });
		return done === 'done' ? did('moved') : stale();
	}
};
