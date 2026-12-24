import { database } from '#lib/server/db/index.ts';
import { readPlace } from '#lib/server/github/connection.ts';
import { allowed } from '#lib/server/guard.ts';
import { readNumbersHere } from '#lib/server/import/from.ts';
import { countBrought } from '#lib/server/import/take-back.ts';
import { readMaintenance } from '#lib/server/settings.ts';
import type { PageServerLoad } from './$types';

// The import (docs/SPEC.md, section 12): for the founders, while the hub is in maintenance.

export const load: PageServerLoad = async (event) => {
	const founder = allowed(event, 'settings');
	const db = await database();
	const [maintenance, place, here, brought] = await Promise.all([
		readMaintenance(db, founder),
		readPlace(db),
		readNumbersHere(db),
		countBrought(db)
	]);
	return { closed: maintenance.on, project: place?.project, here, brought };
};
