import { fail } from '@sveltejs/kit';
import { typed } from '#lib/form.ts';
import { rightsOf, SWITCHED_ROLES, SWITCHES } from '#lib/roles.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { readChoices, setRight } from '#lib/server/members.ts';
import type { Actions, PageServerLoad } from './$types';

const readSwitchedRole = (url: URL) =>
	SWITCHED_ROLES.find((role) => role === url.searchParams.get('role'));

export const load: PageServerLoad = async (event) => {
	allowed(event, 'members');
	const role = readSwitchedRole(event.url) ?? SWITCHED_ROLES[0] ?? 'qa';
	return { role, rights: rightsOf(role, await readChoices(await database())) };
};

export const actions: Actions = {
	// The address says which one, the form says whether it is wanted.
	right: async (event) => {
		const founder = allowed(event, 'members');
		const role = readSwitchedRole(event.url);
		const right = Object.values(SWITCHES)
			.flat()
			.find((one) => one === event.url.searchParams.get('right'));
		if (!role || !right) return fail(400);
		const wanted = typed(await event.request.formData(), 'wanted') === 'yes';
		await setRight(await database(), founder, role, right, wanted);
	}
};
