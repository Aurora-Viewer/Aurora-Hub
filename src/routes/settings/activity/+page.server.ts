import { MOST_ROWS, readRowsShown } from '#lib/board.ts';
import { readActivity } from '#lib/server/activity.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	allowed(event, 'settings');
	const shown = readRowsShown(event.url.searchParams);
	const { rows, more } = await readActivity(await database(), shown);
	return { rows, more: more && shown < MOST_ROWS, shown, now: new Date() };
};
