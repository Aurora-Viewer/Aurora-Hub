import { SITE } from '$app/env/private';
import { BELL } from '#lib/bell.ts';
import type { Waiting } from '#lib/components/team-pages.ts';
import { can, isTeam } from '#lib/roles.ts';
import { readBell } from '#lib/server/bell.ts';
import { database } from '#lib/server/db/index.ts';
import { readFreeze } from '#lib/server/freeze.ts';
import { countWaiting } from '#lib/server/moderation.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ depends, locals: { locale, person }, url }) => {
	// The bell is read again on every page, and when a page asks.
	depends(BELL);
	void url.pathname;
	const at = new Date();
	const db = await database();
	const waiting: Waiting =
		person && can(person, 'moderation') ? { moderation: await countWaiting(db, person) } : {};
	return {
		locale,
		testSite: SITE === 'test',
		person: person && {
			username: person.username,
			role: person.role,
			rights: person.rights,
			photo: person.photo,
			showAdult: person.showAdult
		},
		bell: person && { rows: await readBell(db, person.id), at },
		waiting,
		freeze: isTeam(person?.role) ? await readFreeze(db, at) : undefined
	};
};
