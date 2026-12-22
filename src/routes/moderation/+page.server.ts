import { fail, type RequestEvent } from '@sveltejs/kit';
import { readNumbers } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import type { Decided } from '#lib/moderation.ts';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import {
	decideHeld,
	keepApart,
	mergePosts,
	readPair,
	readQueue,
	undoDecision
} from '#lib/server/moderation.ts';
import type { Actions, PageServerLoad } from './$types';

// The moderation queue (docs/SPEC.md, section 7.1): one post at a time.

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'moderation');
	const db = await database();
	const now = new Date();
	const read = (name: string) => readNumbers(event.url.searchParams.get(name) ?? '');
	const skipped = read('skipped');
	// Two posts someone wants to compare come before what waits.
	const [one, two] = can(person.role, 'merge-duplicates') ? read('pair') : [];
	const [pair, queue] = await Promise.all([
		one && two ? readPair(db, one, two, person.id) : undefined,
		readQueue(db, person, skipped, now)
	]);
	return { pair, queue, skipped, now };
};

/** The posts a button is about. */
async function readForm({ request }: RequestEvent) {
	const form = await request.formData();
	const read = (field: string) => readNumbers(typed(form, field))[0] ?? 0;
	return { id: read('id'), other: read('other') };
}

/** What was decided, or that someone else was faster. */
const said = (decided: Decided | undefined, undone = false) =>
	decided
		? { decided, undone }
		: fail(409, { why: undone ? ('late' as const) : ('changed' as const) });

export const actions: Actions = {
	publish: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await decideHeld(await database(), person, id, 'publish'));
	},

	reject: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await decideHeld(await database(), person, id, 'reject'));
	},

	merge: async (event) => {
		const person = allowed(event, 'merge-duplicates');
		const { id, other } = await readForm(event);
		return said(await mergePosts(await database(), person, id, other));
	},

	separate: async (event) => {
		const person = allowed(event, 'merge-duplicates');
		const { id, other } = await readForm(event);
		return said(await keepApart(await database(), person, id, other));
	},

	undo: async (event) => {
		const person = allowed(event, 'moderation');
		const { id } = await readForm(event);
		return said(await undoDecision(await database(), person, id), true);
	}
};
