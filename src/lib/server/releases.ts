import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { clockAt, plusDays, TEAM_ZONE } from '../days.ts';
import { releaseDays } from '../labels.ts';
import { cycleOf, type Cycle, type Planned } from '../releases.ts';
import { isShown } from './board.ts';
import { readReleases } from './calendar.ts';
import type { Database } from './db/index.ts';
import { person, post, postStep } from './db/schema.ts';
import { holding } from './work.ts';

// The next release (docs/SPEC.md, section 7.8): the calendar says when, the hub says what is planned.
// What GitHub says of it is in src/lib/server/github/changes.ts.

/** How far one looks for the next release. */
const A_YEAR = 365;

/** The next release and its two weeks, for someone in that time zone. */
export async function readCycle(
	db: Database,
	now = new Date(),
	zone = TEAM_ZONE
): Promise<Cycle | undefined> {
	const { day } = clockAt(now, zone);
	// The one before can have ended in the middle of them.
	return cycleOf(await readReleases(db, plusDays(day, -15), plusDays(day, A_YEAR), zone), now);
}

/**
 * The days a freeze can last until: the next releases of the calendar, or the usual days when it has
 * none. The one that is chosen stays among them when the calendar changes.
 */
export async function readReleaseDays(
	db: Database,
	chosen: Date | null | undefined,
	now = new Date()
): Promise<Date[]> {
	const { day } = clockAt(now, TEAM_ZONE);
	const found = await readReleases(db, day, plusDays(day, A_YEAR), TEAM_ZONE);
	const days = found.flatMap(({ at }) => (at && at > now ? [at] : [])).slice(0, 3);
	const all = days.length > 0 ? days : releaseDays(now);
	if (!chosen || all.some((one) => one.getTime() === chosen.getTime())) return all;
	return [...all, chosen].sort((a, b) => a.getTime() - b.getTime());
}

/** What the team said yes to and has not finished, the newest first. */
export async function readPlanned(
	db: Database,
	rows: number
): Promise<{ count: number; newest: Planned[] }> {
	const isPlanned = and(isShown, inArray(post.status, ['planned', 'working']));
	const since = sql<Date>`coalesce((
		select max(${postStep.createdAt}) from ${postStep}
		where ${postStep.postId} = ${post.id} and ${postStep.status} = ${post.status}
	), ${post.createdAt})`.mapWith(post.createdAt);
	const [[all], newest] = await Promise.all([
		db.select({ count: count() }).from(post).where(isPlanned),
		db
			.select({
				id: post.id,
				kind: post.kind,
				title: post.title,
				status: post.status,
				by: person.username,
				at: since
			})
			.from(post)
			.leftJoin(sql`${holding} as held`, sql`held.post_id = ${post.id}`)
			.leftJoin(person, eq(person.id, sql`held.person_id`))
			.where(isPlanned)
			.orderBy(desc(since), desc(post.id))
			.limit(rows)
	]);
	return { count: all?.count ?? 0, newest };
}
