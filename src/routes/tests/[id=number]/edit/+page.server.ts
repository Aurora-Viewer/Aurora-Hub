import { error, fail, redirect } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { changeSteps, readDraft, readTestForm } from '#lib/server/test-form.ts';
import { editTest, readAskable, readTestDraft } from '#lib/server/tests.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'create-tests');
	const { id } = event.params;
	const db = await database();
	const found = await readTestDraft(db, id, person);
	// Its page says that it is closed, or that it is not there.
	if (!found) redirect(303, `/tests/${String(id)}`);
	return {
		id,
		...found,
		askable: await readAskable(db, found.draft.people),
		mayLink: can(person, 'tasks')
	};
};

export const actions: Actions = {
	save: async (event) => {
		const person = allowed(event, 'create-tests');
		const { id } = event.params;
		const form = await event.request.formData();
		const db = await database();
		const read = await readTestForm(db, person, form);
		if ('wrong' in read) return fail(400, read);
		const done = await editTest(db, id, read.text, typed(form, 'version'));
		if (done === 'gone') error(404, 'No such test');
		if (done !== 'done') return fail(409, { draft: readDraft(form), changed: true as const });
		redirect(303, `/tests/${String(id)}?saved=yes`);
	},

	/** One more step or one less, without JavaScript. */
	steps: async (event) => {
		allowed(event, 'create-tests');
		return { draft: changeSteps(await event.request.formData()) };
	}
};
