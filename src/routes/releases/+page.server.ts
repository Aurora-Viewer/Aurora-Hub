import { readRowsShown } from '#lib/board.ts';
import { clockAt, TEAM_ZONE } from '#lib/days.ts';
import { SHOWS, usualDay } from '#lib/releases.ts';
import { can } from '#lib/roles.ts';
import { readTheirZone } from '#lib/server/cookies.ts';
import { database } from '#lib/server/db/index.ts';
import { readChanges } from '#lib/server/github/changes.ts';
import { readMeans } from '#lib/server/github/connection.ts';
import { allowed } from '#lib/server/guard.ts';
import { readCycle, readPlanned } from '#lib/server/releases.ts';
import type { PageServerLoad } from './$types';

// The next release (docs/SPEC.md, section 7.8): when it is, from the calendar, and what goes in it.

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'releases');
	const { searchParams } = event.url;
	const { zone, known } = readTheirZone(event.cookies);
	const now = new Date();
	const rows = readRowsShown(searchParams);
	const [db, means] = await Promise.all([database(), readMeans()]);
	const [cycle, { github, later }, planned] = await Promise.all([
		readCycle(db, now, zone),
		readChanges(db, means, now),
		readPlanned(db, rows)
	]);
	return {
		cycle,
		github,
		/** It comes after the page, when GitHub is asked again. */
		later,
		planned,
		shows: SHOWS.find((one) => one === searchParams.get('show')) ?? 'merged',
		rows,
		zone,
		known,
		/** Who opens the calendar plans the next one there. */
		plan: can(person, 'calendar') ? usualDay(clockAt(now, TEAM_ZONE).day) : undefined,
		now
	};
};
