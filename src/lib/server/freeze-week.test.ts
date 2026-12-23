import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDraft, planOf, type Draft } from '../calendar.ts';
import { writeFreeze } from '../labels.ts';
import type { Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import { addEvent, changeEvent, removeEvent } from './calendar.ts';
import type { Database } from './db/index.ts';
import { calendarEvent, change, person, setting } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { followCalendar, readEveryWeek, setEveryWeek } from './freeze-week.ts';
import { readFreeze, setFreeze } from './freeze.ts';

let db: Database;
let founder: { id: string; role: Role; username: string };

// Releases on Thursdays at 21:00 in Paris, every two weeks: the next one is on the 21st.
const FIRST = '2027-01-07';
const RELEASE = '2027-01-21T20:00:00.000Z';
const NEXT = '2027-02-04T20:00:00.000Z';
const BEFORE = '2027-01-14T19:59:00Z';
const STARTS = '2027-01-14T20:00:00Z';
const LATER = '2027-01-16T10:00:00Z';

beforeAll(async () => {
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'founder.test', role: 'founder' })
		.returning({ id: person.id });
	founder = { id: made?.id ?? '', role: 'founder', username: 'founder.test' };
}, 60_000);

let event: number;
beforeEach(async () => {
	await db.delete(calendarEvent);
	await db.delete(setting);
	event = (await addEvent(db, founder, plan(FIRST))).id;
	await setEveryWeek(db, founder, true, new Date('2027-01-08T12:00:00Z'));
	await db.delete(change);
});

function plan(day: string, some: Partial<Draft> = {}) {
	const read = planOf({ ...newDraft(day, 'release'), ...some });
	if ('wrong' in read) throw new Error(read.wrong);
	return read.plan;
}
/** How it is at that moment, once the hub looked at the calendar. */
async function at(now: string) {
	await followCalendar(db, new Date(now));
	return writeFreeze(await readFreeze(db, new Date(now)));
}
/** By a founder. */
const set = (until: string | null | undefined, now: string) =>
	setFreeze(
		db,
		founder,
		until === undefined ? undefined : { until: until === null ? null : new Date(until) },
		new Date(now)
	);
const log = async () =>
	(await readActivity(db, 20)).rows.flatMap(({ who, deed, at }) =>
		deed.is === 'freeze'
			? [`${who ?? (deed.byItself ? 'hub' : '?')} ${deed.on ? 'on' : 'off'} ${at.toISOString()}`]
			: []
	);

describe('the freeze of every release-candidate week', () => {
	it('starts seven days before a release, and ends with it', async () => {
		expect(await at(BEFORE)).toBe('off');
		expect(await at(STARTS)).toBe(RELEASE);
		expect(await at(LATER)).toBe(RELEASE);
		expect(await at('2027-01-21T20:00:30Z')).toBe('off');
		expect(await at('2027-01-22T12:00:00Z')).toBe('off');
		// The log says it once, without a name.
		expect(await log()).toEqual([`hub off ${RELEASE}`, 'hub on 2027-01-14T20:00:00.000Z']);
		expect(await at('2027-01-28T20:00:00Z')).toBe(NEXT);
	});

	it('is off until a founder wants it', async () => {
		await db.delete(setting);
		expect(await readEveryWeek(db)).toBe(false);
		expect(await at(LATER)).toBe('off');
		// In the middle of such a week, it starts at once.
		await setEveryWeek(db, founder, true, new Date(LATER));
		expect(await readEveryWeek(db)).toBe(true);
		expect(writeFreeze(await readFreeze(db, new Date(LATER)))).toBe(RELEASE);
		const [on, wanted] = (await readActivity(db, 2)).rows
			.map(({ who, deed }) => ({ who, is: deed.is }))
			.sort((a, b) => a.is.localeCompare(b.is));
		expect(on).toEqual({ who: null, is: 'freeze' });
		expect(wanted).toEqual({ who: 'founder.test', is: 'freeze-every-week' });

		// Turned off, the one that is on stays.
		await setEveryWeek(db, founder, false, new Date(LATER));
		expect(await at(LATER)).toBe(RELEASE);
		expect(await at('2027-01-28T20:00:00Z')).toBe('off');
	});

	it('does not come back for the same release once a founder ended it', async () => {
		await at(STARTS);
		await set(undefined, LATER);
		expect(await at('2027-01-17T12:00:00Z')).toBe('off');
		// "Undo" gives it back, and it still goes with the release.
		await set(RELEASE, '2027-01-17T12:00:00Z');
		expect(await at('2027-01-17T12:01:00Z')).toBe(RELEASE);
		await set(undefined, '2027-01-18T12:00:00Z');
		expect(await at('2027-01-20T12:00:00Z')).toBe('off');
		expect(await at('2027-01-28T20:00:00Z')).toBe(NEXT);
	});

	it('leaves the one of a founder as it is', async () => {
		await set(null, BEFORE);
		expect(await at(LATER)).toBe('on');
		await set(undefined, '2027-01-17T12:00:00Z');
		expect(await at('2027-01-17T12:01:00Z')).toBe('off');
	});

	it('goes on until the release after one that ended before it', async () => {
		await set('2027-01-15T20:00:00Z', BEFORE);
		expect(await at(STARTS)).toBe('2027-01-15T20:00:00.000Z');
		expect(await at('2027-01-15T20:00:30Z')).toBe(RELEASE);
	});

	it('follows a release that moves, or that is gone', async () => {
		await at(STARTS);
		const move = async (found: { id: number; on: string }, which: 'one' | 'all', day: string) => {
			const to = plan(day, { repeat: 'never' });
			const moved = await changeEvent(db, founder, { ...found, which }, to, new Date(LATER));
			if (!moved) throw new Error('not moved');
			return moved;
		};
		const alone = await move({ id: event, on: '2027-01-21' }, 'one', '2027-01-22');
		expect(await at(LATER)).toBe('2027-01-22T20:00:00.000Z');
		// A week later, it is not the week of the fixes any more.
		const later = await move(alone, 'all', '2027-01-29');
		expect(await at('2027-01-17T12:00:00Z')).toBe('off');
		expect(await at('2027-01-22T20:00:00Z')).toBe('2027-01-29T20:00:00.000Z');
		await removeEvent(db, founder, { ...later, which: 'all' }, new Date('2027-01-23T12:00:00Z'));
		expect(await at('2027-01-23T12:01:00Z')).toBe('off');
	});
});

it('says that any freeze reached its end, also when the hub was stopped meanwhile', async () => {
	await setEveryWeek(db, founder, false, new Date(BEFORE));
	await set(RELEASE, BEFORE);
	expect(await at('2027-01-25T12:00:00Z')).toBe('off');
	expect(await log()).toEqual([
		`hub off ${RELEASE}`,
		`founder.test on ${new Date(BEFORE).toISOString()}`
	]);
});
