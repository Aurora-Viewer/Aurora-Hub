import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { readPostNumber } from '#lib/address.ts';
import { MOST_ROWS, readRowsShown } from '#lib/board.ts';
import { typed } from '#lib/form.ts';
import { can } from '#lib/roles.ts';
import { database, type Database } from '#lib/server/db/index.ts';
import { readMeans } from '#lib/server/github/connection.ts';
import { tellGitHubNow } from '#lib/server/github/issues.ts';
import { giveTo, readGiving, undoWork } from '#lib/server/giving.ts';
import { allowed, signedIn } from '#lib/server/guard.ts';
import type { Person } from '#lib/server/sign-in/sessions.ts';
import {
	readDone,
	readMyWork,
	readTaking,
	readWorkers,
	readWorkRow,
	setTaking
} from '#lib/server/work.ts';
import { mayTake, seesWork, type Thing, type WorkAnswer } from '#lib/work.ts';
import type { Actions, PageServerLoad } from './$types';

/** Who is asking, when they do work or give it. */
function works(event: RequestEvent): Person {
	const person = signedIn(event);
	if (!seesWork(person)) error(403, 'No work of theirs');
	return person;
}

export const load: PageServerLoad = async (event) => {
	const person = works(event);
	const gives = can(person, 'assign');
	const rows = readRowsShown(event.url.searchParams);
	const db = await database();
	const [work, taking, workers] = await Promise.all([
		readMyWork(db, person, rows),
		readTaking(db),
		gives ? readWorkers(db, person.id) : undefined
	]);
	return {
		work,
		workers,
		me: person.id,
		mayTake: mayTake(person, taking),
		/** The switch, for who gives work. */
		taking: gives ? taking : undefined,
		more: rows < MOST_ROWS && work.free?.more,
		rows
	};
};

const refuse = (status: number, answer: WorkAnswer) => fail(status, answer);

/** What a form is about: a post or a task. */
function readThing(form: FormData): Thing {
	const task = readPostNumber(typed(form, 'task'));
	return task ? { task } : (readPostNumber(typed(form, 'post')) ?? 0);
}

/** The line as it is now, and what can be taken back. */
async function answer(db: Database, person: Person, about: Thing, undone = false) {
	const [row, workers, done] = await Promise.all([
		readWorkRow(db, about),
		can(person, 'assign') ? readWorkers(db, person.id) : undefined,
		undone ? undefined : readDone(db, about, person.id)
	]);
	if (!row) return refuse(409, { why: 'changed', about });
	return { row, workers, done } satisfies WorkAnswer;
}

export const actions: Actions = {
	/** "Assign to…", "I'll take it" and "Let go". */
	assign: async (event) => {
		const person = works(event);
		const form = await event.request.formData();
		const about = readThing(form);
		const db = await database();
		const done = await giveTo(db, person, about, readGiving(form, person.id));
		if (done === 'not-theirs') error(403, 'Not theirs to give');
		if (done !== 'done') return refuse(409, { why: 'changed', about });
		await tellGitHubNow(db, await readMeans());
		return answer(db, person, about);
	},

	undo: async (event) => {
		const person = works(event);
		const form = await event.request.formData();
		const about = readThing(form);
		const db = await database();
		if (!(await undoWork(db, person, readPostNumber(typed(form, 'work')) ?? 0))) {
			return refuse(409, { why: 'late', about });
		}
		await tellGitHubNow(db, await readMeans());
		return answer(db, person, about, true);
	},

	/** "Developers can take work themselves". */
	taking: async (event) => {
		const person = allowed(event, 'assign');
		const wanted = typed(await event.request.formData(), 'wanted') === 'yes';
		await setTaking(await database(), person, wanted);
	}
};
