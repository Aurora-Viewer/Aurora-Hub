import { error, fail } from '@sveltejs/kit';
import { readNumbers } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed, signedIn } from '#lib/server/guard.ts';
import {
	countClosedTests,
	hasTests,
	putTestBack,
	readClosedTests,
	readRemovedTest,
	readTests
} from '#lib/server/tests.ts';
import { seesAllTests } from '#lib/tests.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const person = signedIn(event);
	const params = event.url.searchParams;
	const closed = params.get('closed') === 'yes';
	const [removed = 0] = readNumbers(params.get('removed') ?? '');
	const db = await database();
	// A resident who was never given one has nothing to do here.
	if (!(await hasTests(db, person))) error(403, 'No test asks for them');
	const [open, over, gone] = await Promise.all([
		closed ? { forThem: [], others: await readClosedTests(db, person) } : readTests(db, person),
		countClosedTests(db, person),
		removed ? readRemovedTest(db, person.id, removed) : undefined
	]);
	return {
		...open,
		closed,
		over,
		removed: gone,
		all: seesAllTests(person),
		mayAdd: can(person, 'create-tests'),
		now: new Date()
	};
};

export const actions: Actions = {
	/** Undo, for one that was removed. */
	putBack: async (event) => {
		const person = allowed(event, 'create-tests');
		const [id = 0] = readNumbers(typed(await event.request.formData(), 'test'));
		const db = await database();
		const test = await readRemovedTest(db, person.id, id);
		if (!test || !(await putTestBack(db, person, id))) return fail(409, { why: 'late' as const });
		return { back: test };
	}
};
