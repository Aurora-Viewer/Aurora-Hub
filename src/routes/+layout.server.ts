import { dev } from '$app/env';
import { BACKUPS, SITE } from '$app/env/private';
import { BELL } from '#lib/bell.ts';
import type { Waiting } from '#lib/components/team-pages.ts';
import { can, isTeam } from '#lib/roles.ts';
import { readBackups } from '#lib/server/backups.ts';
import { readWholeBell } from '#lib/server/bell.ts';
import { database } from '#lib/server/db/index.ts';
import { readFreeze } from '#lib/server/freeze.ts';
import { readLogin } from '#lib/server/github/account.ts';
import { readNext } from '#lib/server/calendar.ts';
import { readTheirZone } from '#lib/server/cookies.ts';
import { countWaiting } from '#lib/server/moderation.ts';
import { countForTeam } from '#lib/server/requests.ts';
import { countReviews } from '#lib/server/reviews.ts';
import { readMaintenance } from '#lib/server/settings.ts';
import { countTestsFor, hasTests } from '#lib/server/tests.ts';
import { seesAllTests } from '#lib/tests.ts';
import type { LayoutServerLoad } from './$types';

/** Nothing makes backups on a PC: there, the last one is made up. */
const lastBackups = async (now: Date) =>
	dev && !BACKUPS
		? { is: 'safe' as const, last: new Date(now.getTime() - 9 * 3_600_000) }
		: readBackups(BACKUPS, now);

export const load: LayoutServerLoad = async ({
	cookies,
	depends,
	locals: { locale, person },
	url
}) => {
	// The bell is read again on every page, and when a page asks.
	depends(BELL);
	void url.pathname;
	const at = new Date();
	const db = await database();
	const waiting: Waiting = {
		...(person && can(person, 'moderation') && { moderation: await countWaiting(db, person) }),
		...(person && can(person, 'requests') && { inbox: await countForTeam(db, person.id) }),
		...(person && can(person, 'answer-reviews') && { reviews: await countReviews(db) }),
		...(person && seesAllTests(person) && { tests: await countTestsFor(db, person) })
	};
	const maintenance = await readMaintenance(db, person);
	const hours = person && can(person, 'calendar') ? readTheirZone(cookies) : undefined;
	return {
		locale,
		testSite: SITE === 'test',
		maintenance: maintenance.on,
		/** Whoever reads this page cannot post, vote nor comment for now. */
		readOnly: maintenance.readOnly || !!person?.blocked,
		/** Nor write to the team. Someone who is blocked can. */
		noRequests: maintenance.readOnly,
		blocked: person?.blocked,
		person: person && {
			username: person.username,
			role: person.role,
			rights: person.rights,
			photo: person.photo,
			showAdult: person.showAdult
		},
		bell: person && { rows: await readWholeBell(db, person), at },
		waiting,
		/** They linked their GitHub account: the header shows its page. */
		gitHub: !!person && (await readLogin(db, person.id)) !== undefined,
		/** The Test bench is not in a menu of theirs, and has something for them. */
		bench: !!person && !seesAllTests(person) && (await hasTests(db, person)),
		freeze: isTeam(person?.role) ? await readFreeze(db, at) : undefined,
		// For who can do something about it.
		backups: can(person, 'settings') ? await lastBackups(at) : undefined,
		at,
		// The next event, for who has the calendar: nobody else gets anything of it.
		hours,
		next: person && hours ? await readNext(db, person, hours.zone, at) : undefined
	};
};
