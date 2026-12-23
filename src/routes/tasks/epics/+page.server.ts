import { fail, redirect } from '@sveltejs/kit';
import { readTitle } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { database } from '#lib/server/db/index.ts';
import { addEpic, countClosedEpics, readEpics } from '#lib/server/epics.ts';
import { allowed } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'tasks');
	const closed = event.url.searchParams.get('closed') === 'yes';
	const db = await database();
	const [epics, over] = await Promise.all([readEpics(db, closed), countClosedEpics(db)]);
	return { epics, closed, over, me: person.id, now: new Date() };
};

export const actions: Actions = {
	/** A title, and its page opens to say the rest. */
	add: async (event) => {
		const person = allowed(event, 'epics');
		const title = readTitle(typed(await event.request.formData(), 'title'));
		if (!title) return fail(400, { why: 'title' as const });
		const id = await addEpic(await database(), person, title);
		redirect(303, `/tasks/epics/${String(id)}`);
	}
};
