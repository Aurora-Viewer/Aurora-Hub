import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newDraft, planFrom, planOf, type Draft, type Plan } from '../calendar.ts';
import { UNDO_LASTS } from '../progress.ts';
import type { Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import {
	addEvent,
	changeEvent,
	hasLink,
	makeLink,
	readCalendar,
	readEvent,
	readLink,
	readNext,
	removeEvent,
	stopLink,
	undoRemoval
} from './calendar.ts';
import type { Database } from './db/index.ts';
import { calendarEvent, calendarLink, change, person } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { setRight, setRole } from './members.ts';
import { collectData, deleteAccount } from './profile.ts';

let db: Database;
let turn = 0;

async function newPerson(role: Role) {
	const avatarKey = `c0000000-0000-4000-8000-${String(++turn).padStart(12, '0')}`;
	const username = `${role}${String(turn)}.test`;
	const [one] = await db
		.insert(person)
		.values({ username, role, avatarKey })
		.returning({ id: person.id });
	return { id: one?.id ?? '', role, username };
}
type Someone = Awaited<ReturnType<typeof newPerson>>;

let dev: Someone;
let other: Someone;
let manager: Someone;
let founder: Someone;

beforeAll(async () => {
	db = await openForTests();
	[dev, other, manager, founder] = await Promise.all([
		newPerson('developer'),
		newPerson('developer'),
		newPerson('manager'),
		newPerson('founder')
	]);
});
beforeEach(async () => {
	await db.delete(calendarEvent);
	await db.delete(change);
});

// A Thursday, four times.
const DAYS = ['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28'] as const;
const [FIRST, SECOND, THIRD, LAST] = DAYS;

function plan(some: Partial<Draft> = {}): Plan {
	const read = planOf({ ...newDraft(FIRST), ...some });
	if ('wrong' in read) throw new Error(read.wrong);
	return read.plan;
}
const weekly = (some: Partial<Draft> = {}) =>
	plan({ repeat: 'week', ends: 'times', times: '4', ...some });

/** What is in the calendar of early 2027: "2027-01-07 21:00 meeting". */
async function listed(who = dev, zone = 'Europe/Paris') {
	const found = await readCalendar(db, who, '2027-01-01', '2027-03-31', zone);
	return found.map(({ from, hour, kind, title }) => `${from} ${hour ?? 'day'} ${title ?? kind}`);
}
const meetings = (days: readonly string[]) => days.map((day) => `${day} 21:00 meeting`);

describe('an event', () => {
	it('is read by everyone, and changed by whoever made it and those who lead', async () => {
		const added = await addEvent(db, dev, plan());
		const asked = { ...added, which: 'all' } as const;
		expect((await readEvent(db, dev, added))?.may).toBe(true);
		expect((await readEvent(db, other, added))?.may).toBe(false);
		expect((await readEvent(db, manager, added))?.may).toBe(true);
		expect(await changeEvent(db, other, asked, plan({ title: 'Mine now' }))).toBeUndefined();
		expect(await removeEvent(db, other, asked)).toBeUndefined();
		expect(await changeEvent(db, manager, asked, plan({ title: 'Sprint' }))).toEqual(added);
		expect(await listed(other)).toEqual([`${FIRST} 21:00 Sprint`]);
		expect((await readEvent(db, dev, added))?.who?.username).toBe(dev.username);
	});

	it('that takes days is there on each of them, and an hour is the reader’s', async () => {
		await addEvent(db, dev, plan({ kind: 'away', day: '2026-12-30', last: '2027-01-02' }));
		await addEvent(db, dev, plan());
		expect(await listed()).toEqual(['2026-12-30 day away', `${FIRST} 21:00 meeting`]);
		expect(await listed(dev, 'Asia/Tokyo')).toEqual([
			'2026-12-30 day away',
			'2027-01-08 05:00 meeting'
		]);
	});

	it('never sends someone else away', async () => {
		const added = await addEvent(db, dev, plan());
		const away = plan({ kind: 'away' });
		expect(await changeEvent(db, manager, { ...added, which: 'all' }, away)).toBeUndefined();
		expect(await changeEvent(db, dev, { ...added, which: 'all' }, away)).toBeDefined();
	});
});

describe('changing an event that comes back', () => {
	it('changes only that day', async () => {
		const { id } = await addEvent(db, dev, weekly());
		const alone = await changeEvent(
			db,
			dev,
			{ id, on: SECOND, which: 'one' },
			plan({ day: '2027-01-15', time: '18:00', title: 'Moved', repeat: 'week' })
		);
		expect(await listed()).toEqual([
			`${FIRST} 21:00 meeting`,
			'2027-01-15 18:00 Moved',
			`${THIRD} 21:00 meeting`,
			`${LAST} 21:00 meeting`
		]);
		// It is an event of its own from then on, and never comes back by itself.
		if (!alone) throw new Error('not changed');
		expect(await readEvent(db, dev, alone)).toMatchObject({ alone: true, repeat: null });
		expect(await readEvent(db, dev, { id, on: SECOND })).toBeUndefined();
		// The others change without it.
		await changeEvent(db, dev, { id, on: FIRST, which: 'all' }, weekly({ time: '20:00' }));
		expect(await listed()).toContain('2027-01-15 18:00 Moved');
		expect(await listed()).toHaveLength(4);
	});

	it('changes that day and the following, that go on as many times', async () => {
		const { id } = await addEvent(db, dev, weekly());
		const kept = await readEvent(db, dev, { id, on: THIRD });
		if (!kept) throw new Error('not there');
		const rest = planFrom(kept, THIRD, 'next');
		expect(rest).toMatchObject({ day: THIRD, repeat: { times: 2 } });
		const next = await changeEvent(
			db,
			dev,
			{ id, on: THIRD, which: 'next' },
			{ ...rest, time: '19:00' }
		);
		expect(next).toEqual({ id: expect.any(Number) as number, on: THIRD });
		expect(next?.id).not.toBe(id);
		expect(await listed()).toEqual([
			`${FIRST} 21:00 meeting`,
			`${SECOND} 21:00 meeting`,
			`${THIRD} 19:00 meeting`,
			`${LAST} 19:00 meeting`
		]);
	});

	it('changes all of them, and the days taken away move along', async () => {
		const { id } = await addEvent(db, dev, weekly());
		await removeEvent(db, dev, { id, on: SECOND, which: 'one' });
		await changeEvent(db, dev, { id, on: THIRD, which: 'one' }, plan({ day: THIRD, title: 'Own' }));
		// Fridays from now on.
		const friday = weekly({ day: '2027-01-08' });
		expect(await changeEvent(db, dev, { id, on: FIRST, which: 'next' }, friday)).toEqual({
			id,
			on: '2027-01-08'
		});
		expect(await listed()).toEqual([
			'2027-01-08 21:00 meeting',
			`${THIRD} 21:00 Own`,
			'2027-01-29 21:00 meeting'
		]);
		// The one that was changed alone still stands for the Friday of its week.
		await removeEvent(db, dev, { id, on: '2027-01-08', which: 'all' });
		expect(await listed()).toEqual([]);
	});

	it('takes along what was changed or removed after that day', async () => {
		const { id } = await addEvent(db, dev, weekly());
		await removeEvent(db, dev, { id, on: LAST, which: 'one' });
		await changeEvent(db, dev, { id, on: THIRD, which: 'one' }, plan({ day: THIRD, title: 'Own' }));
		const next = await changeEvent(
			db,
			dev,
			{ id, on: SECOND, which: 'next' },
			weekly({ day: SECOND, times: '3', title: 'New' })
		);
		if (!next) throw new Error('not changed');
		expect(await listed()).toEqual([
			`${FIRST} 21:00 meeting`,
			`${SECOND} 21:00 New`,
			`${THIRD} 21:00 Own`
		]);
		await removeEvent(db, dev, { ...next, which: 'all' });
		expect(await listed()).toEqual(meetings([FIRST]));
	});
});

describe('removing, and Undo', () => {
	const remove = async (which: 'one' | 'next' | 'all', on: string, some?: Partial<Draft>) => {
		const { id } = await addEvent(db, dev, weekly(some));
		const removed = await removeEvent(db, dev, { id, on, which });
		if (!removed) throw new Error('not removed');
		return removed;
	};

	it('takes away that day, or that one and the following, or all', async () => {
		const one = await remove('one', SECOND);
		expect(await listed()).toEqual(meetings([FIRST, THIRD, LAST]));
		expect(await undoRemoval(db, dev, one)).toBe(true);
		expect(await listed()).toEqual(meetings(DAYS));
		// Twice does nothing more.
		expect(await undoRemoval(db, dev, one)).toBe(false);
		await db.delete(calendarEvent);

		const next = await remove('next', SECOND);
		expect(await listed()).toEqual(meetings([FIRST]));
		expect(await undoRemoval(db, dev, next)).toBe(true);
		expect(await listed()).toEqual(meetings(DAYS));
		await db.delete(calendarEvent);

		const all = await remove('all', THIRD);
		expect(await listed()).toEqual([]);
		expect(await undoRemoval(db, dev, all)).toBe(true);
		expect(await listed()).toEqual(meetings(DAYS));
	});

	it('gives back what was special about its days', async () => {
		const { id } = await addEvent(db, dev, weekly());
		await removeEvent(db, dev, { id, on: SECOND, which: 'one' });
		await changeEvent(db, dev, { id, on: THIRD, which: 'one' }, plan({ day: THIRD, title: 'Own' }));
		const before = await listed();
		for (const which of ['next', 'all'] as const) {
			const gone = await removeEvent(db, dev, { id, on: FIRST, which });
			expect(await listed()).toEqual([]);
			if (gone) await undoRemoval(db, dev, gone);
			expect(await listed()).toEqual(before);
		}
		const later = await removeEvent(db, dev, { id, on: LAST, which: 'next' });
		if (later) await undoRemoval(db, dev, later);
		expect(await listed()).toEqual(before);
	});

	it('is for who may change it, and nothing of a removed event stays', async () => {
		const gone = await remove('all', FIRST);
		expect(await undoRemoval(db, other, gone)).toBe(false);
		expect(await removeEvent(db, dev, { id: gone.id, on: FIRST, which: 'all' })).toBeUndefined();
		const later = new Date(Date.now() + UNDO_LASTS + 1000);
		const added = await addEvent(db, dev, plan(), later);
		await removeEvent(db, dev, { ...added, which: 'all' }, later);
		expect(await undoRemoval(db, dev, gone, later)).toBe(false);
		expect(await db.$count(calendarEvent)).toBe(1);
	});
});

it('reminds of the next event of the next 14 days', async () => {
	await addEvent(db, dev, plan({ kind: 'away', day: '2027-01-01', last: '2027-01-20' }));
	await addEvent(db, dev, plan({ kind: 'release', day: '2027-01-21' }));
	const next = (now: string) => readNext(db, dev, 'Europe/Paris', new Date(now));
	expect(await next('2027-01-06T12:00:00Z')).toBeUndefined();
	expect((await next('2027-01-07T12:00:00Z'))?.kind).toBe('release');
	expect(await next('2027-01-21T20:00:00Z')).toBeUndefined();
});

it('says in the activity log what happens to a release, and nothing of the others', async () => {
	const said = async () =>
		(await readActivity(db, 100)).rows.flatMap(({ deed, who }) =>
			deed.is === 'release'
				? [[who, deed.before?.toISOString(), deed.after?.toISOString(), deed.many]]
				: []
		);
	const at = (day: string) => `${day}T20:00:00.000Z`;
	const { username } = manager;
	await addEvent(db, manager, plan());
	const { id } = await addEvent(db, manager, weekly({ kind: 'release' }));
	expect(await said()).toEqual([[username, undefined, at(FIRST), true]]);
	await db.delete(change);

	// Its title says nothing of when it is.
	await changeEvent(
		db,
		manager,
		{ id, on: FIRST, which: 'all' },
		weekly({ kind: 'release', title: 'Aurora' })
	);
	const kept = await readEvent(db, manager, { id, on: THIRD });
	if (!kept) throw new Error('not there');
	await changeEvent(db, manager, { id, on: THIRD, which: 'next' }, planFrom(kept, THIRD, 'next'));
	expect(await said()).toEqual([]);

	await changeEvent(
		db,
		manager,
		{ id, on: SECOND, which: 'one' },
		plan({ kind: 'release', day: '2027-01-15' })
	);
	expect(await said()).toEqual([[username, at(SECOND), at('2027-01-15'), false]]);
	await db.delete(change);
	const gone = await removeEvent(db, manager, { id, on: FIRST, which: 'one' });
	expect(await said()).toEqual([[username, at(FIRST), undefined, false]]);
	await db.delete(change);
	if (gone) await undoRemoval(db, manager, gone);
	expect(await said()).toEqual([[username, undefined, at(FIRST), false]]);
});

describe('the address for a calendar app', () => {
	it('is only kept as a fingerprint, and a new one stops the old one', async () => {
		const first = await makeLink(db, dev, 'fr');
		expect(await hasLink(db, dev)).toBe(true);
		expect(JSON.stringify(await db.select().from(calendarLink))).not.toContain(first);
		expect(await readLink(db, first)).toEqual({ id: dev.id, role: 'developer', locale: 'fr' });
		const second = await makeLink(db, dev, 'en');
		expect(await readLink(db, first)).toBeUndefined();
		expect((await readLink(db, second))?.id).toBe(dev.id);
		await stopLink(db, dev);
		expect(await readLink(db, second)).toBeUndefined();
		expect(await hasLink(db, dev)).toBe(false);
	});

	it('stops with the right', async () => {
		const [someone, secret] = [other, await makeLink(db, other, 'en')];
		await setRight(db, founder, 'developer', 'calendar', false);
		expect(await readLink(db, secret)).toBeUndefined();
		await setRight(db, founder, 'developer', 'calendar', true);
		expect(await readLink(db, secret)).toBeDefined();
		await setRole(db, founder, someone.id, 'tester');
		expect(await readLink(db, secret)).toBeUndefined();
	});
});

it('forgets who left, and keeps what the team planned', async () => {
	const leaving = await newPerson('qa');
	await makeLink(db, leaving, 'en');
	await addEvent(db, leaving, plan({ kind: 'away' }));
	const { id } = await addEvent(db, leaving, plan({ title: 'Retro' }));
	const mine = await collectData(db, leaving.id, 'https://hub.test');
	expect(mine?.calendar).toMatchObject([
		{ kind: 'away' },
		{ title: 'Retro', timeZone: 'Europe/Paris' }
	]);

	// Out of the team, their days away are not said any more.
	await setRole(db, founder, leaving.id, 'resident');
	expect(await listed()).toEqual([`${FIRST} 21:00 Retro`]);
	await deleteAccount(db, leaving.id);
	expect(await listed()).toEqual([`${FIRST} 21:00 Retro`]);
	const [row] = await db.select().from(calendarEvent);
	expect(row).toMatchObject({ id, personId: null });
	expect(await db.$count(calendarLink, eq(calendarLink.personId, leaving.id))).toBe(0);
});
