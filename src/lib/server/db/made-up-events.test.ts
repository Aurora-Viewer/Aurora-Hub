import { expect, it } from 'vitest';
import { instantOf, plusDays, TEAM_ZONE } from '../../days.ts';
import { readNext } from '../calendar.ts';
import { fillWithMadeUpEvents } from './made-up-events.ts';
import { calendarEvent } from './schema.ts';
import { openForTests } from './testing.ts';

it('the event of tomorrow is the next one, whatever the day and the hour', async () => {
	const db = await openForTests();
	const me = { id: '00000000-0000-4000-8000-000000000001', role: 'developer' as const };
	const others: string[] = [];
	// Two weeks: releases come every other one.
	for (let turn = 0; turn < 14; turn += 1) {
		for (const time of ['00:05', '12:00', '17:30', '23:55']) {
			const day = plusDays('2026-12-21', turn);
			const now = instantOf(day, time, TEAM_ZONE);
			await db.delete(calendarEvent);
			await fillWithMadeUpEvents(db, now);
			const next = await readNext(db, me, TEAM_ZONE, now);
			if (next?.title !== 'New water, on the grid') others.push(`${day} ${time}`);
		}
	}
	expect(others).toEqual([]);
});
