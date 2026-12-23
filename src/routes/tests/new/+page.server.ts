import { fail, redirect } from '@sveltejs/kit';
import { readNumbers } from '#lib/address.ts';
import { typed } from '#lib/form.ts';
import { can } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { readMeans, readPlace } from '#lib/server/github/connection.ts';
import { readMerged } from '#lib/server/github/merged.ts';
import { allowed } from '#lib/server/guard.ts';
import { changeSteps, readTestForm } from '#lib/server/test-form.ts';
import { addTest, readAskable } from '#lib/server/tests.ts';
import { NEW_DRAFT, NEW_STEP } from '#lib/tests.ts';
import type { Actions, PageServerLoad } from './$types';

// A new test, on one page. The address says what it is for, and which merged pull request its title
// and its steps come from.

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'create-tests');
	const params = event.url.searchParams;
	const number = (name: string) => readNumbers(params.get(name) ?? '')[0];
	const asked = params.get('pull')?.trim() ?? '';
	const db = await database();
	const [askable, place, way] = await Promise.all([readAskable(db), readPlace(db), readMeans()]);
	const means = place && way;
	const merged = means && asked ? await readMerged(db, means, asked) : undefined;
	const from = typeof merged === 'object' ? merged : undefined;
	const mayLink = can(person, 'tasks');
	const about = { task: mayLink ? number('task') : undefined, post: number('post') };
	return {
		askable,
		mayLink,
		about,
		/** Merged pull requests can be read: the hub is connected to GitHub. */
		connected: !!means,
		asked,
		merged,
		draft: {
			...NEW_DRAFT,
			title: from?.title ?? '',
			steps: from?.steps.length ? from.steps : [NEW_STEP],
			task: String(about.task ?? ''),
			post: String(about.post ?? '')
		}
	};
};

export const actions: Actions = {
	save: async (event) => {
		const person = allowed(event, 'create-tests');
		const form = await event.request.formData();
		const db = await database();
		const read = await readTestForm(db, person, form);
		if ('wrong' in read) return fail(400, read);
		const [pull] = readNumbers(typed(form, 'pull'));
		const id = await addTest(db, person, read.text, pull);
		redirect(303, `/tests/${String(id)}?saved=yes`);
	},

	/** One more step or one less, without JavaScript. */
	steps: async (event) => {
		allowed(event, 'create-tests');
		return { draft: changeSteps(await event.request.formData()) };
	}
};
