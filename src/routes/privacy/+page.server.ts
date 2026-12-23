import { database } from '#lib/server/db/index.ts';
import { readSettings } from '#lib/server/settings.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({
	/** How many months a crash report stays: a founder can change it. */
	crashMonths: (await readSettings(await database()))['crash-months']
});
