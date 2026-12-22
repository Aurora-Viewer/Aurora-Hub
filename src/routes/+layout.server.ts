import { SITE } from '$app/env/private';
import { BELL } from '#lib/bell.ts';
import { readBell } from '#lib/server/bell.ts';
import { database } from '#lib/server/db/index.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ depends, locals: { locale, person }, url }) => {
	// The bell is read again on every page, and when a page asks.
	depends(BELL);
	void url.pathname;
	const at = new Date();
	return {
		locale,
		testSite: SITE === 'test',
		person: person && { username: person.username, role: person.role },
		bell: person && { rows: await readBell(await database(), person.id), at }
	};
};
