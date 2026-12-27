import { eq } from 'drizzle-orm';
import { clockAt, plusDays, TEAM_ZONE, weekdayOf } from '../../days.ts';
import type { Database } from './index.ts';
import { TEAM } from './made-up.ts';
import { calendarEvent, person } from './schema.ts';

// Made-up events around today, for a PC and the tests. The calendar of a built hub starts empty, on the
// test site too: a team that plans there must not find appointments nobody made.

/** Adds them to a calendar that has nothing. */
export async function fillWithMadeUpEvents(db: Database, now = new Date()): Promise<void> {
	if ((await db.$count(calendarEvent)) > 0) return;
	const [team] = await db.select({ id: person.id }).from(person).where(eq(person.username, TEAM));
	const today = clockAt(now, TEAM_ZONE).day;
	const usual = { zone: TEAM_ZONE, personId: team?.id };
	const weekly = { unit: 'week' as const, until: null, times: null };
	/** The next one of that weekday, at least so many days from now. */
	const next = (weekday: number, least: number) => {
		const from = plusDays(today, least);
		return plusDays(from, (weekday - weekdayOf(from) + 7) % 7);
	};
	// Never before the event of tomorrow: the tests expect that one in the header.
	const meets = plusDays(today, 3);
	await db.insert(calendarEvent).values([
		{
			...usual,
			kind: 'release',
			// Two came out already.
			day: plusDays(next(4, 2), -28),
			time: '21:00',
			repeat: { ...weekly, every: 2, weekdays: [4] }
		},
		{
			...usual,
			kind: 'meeting',
			text: 'What everyone does this week, and what is in the way.',
			day: plusDays(meets, -28),
			time: '18:00',
			minutes: 60,
			repeat: { ...weekly, every: 1, weekdays: [weekdayOf(meets)] }
		},
		{
			...usual,
			kind: 'test',
			title: 'New water, on the grid',
			text: 'Bring a boat.',
			day: plusDays(today, 1),
			time: '20:00',
			minutes: 90
		},
		{ ...usual, kind: 'test', day: plusDays(today, 9), time: '20:00', minutes: 60 },
		{ ...usual, kind: 'away', day: plusDays(today, 4), days: 3 }
	]);
}
