import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ArchivedEntry } from '../archive.ts';
import { UNDO_LASTS } from '../progress.ts';
import { readActivity } from './activity.ts';
import {
	bringEntries,
	eraseTakenOut,
	putBack,
	readArchive,
	readArchiveMenu,
	readArchivePart,
	readEntry,
	readTakenOut,
	takeOut
} from './archive.ts';
import type { Database } from './db/index.ts';
import { archivedTask, person } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { eraseOld } from './erase.ts';
import { anEntry as entry } from './import/testing-archive.ts';

/** Noon tomorrow, UTC: always after what the made-up posts say. */
const NOW = new Date(new Date().setUTCHours(36, 0, 0, 0));
const TOO_LATE = new Date(NOW.getTime() + UNDO_LASTS + 1);

let db: Database;
let me: { id: string; username: string };
let other: { id: string; username: string };

const bring = (...entries: ArchivedEntry[]) => bringEntries(db, me, entries, NOW);
const find = async (text: string, only = '') =>
	(await readArchive(db, { text, only, rows: 20 })).rows.map((one) => one.number);
/** What the log says about an entry. */
const logged = async (number: number) =>
	(await readActivity(db, 200)).rows.filter(
		({ deed }) => deed.is === 'archive' && deed.number === number
	);

beforeAll(async () => {
	db = await openForTests();
	const made = await db
		.insert(person)
		.values([
			{ username: 'archive.one', role: 'developer' },
			{ username: 'archive.two', role: 'developer' }
		])
		.returning({ id: person.id, username: person.username });
	[me, other] = made as [typeof me, typeof other];
}, 60_000);

describe('what comes from the old list', () => {
	it('comes once', async () => {
		const two = [entry(90_001, 'Oil the lanterns'), entry(90_002, 'Wind the clocks')];
		expect(await bring(...two)).toEqual(['new', 'new']);
		expect(await bring(...two, entry(90_003, 'Dust the shelves'))).toEqual(['same', 'same', 'new']);
	});

	it('is one line of the log for all of it', async () => {
		const lines = (await readActivity(db, 200)).rows.filter(
			({ deed }) => deed.is === 'import' && deed.did === 'archived'
		);
		expect(lines).toMatchObject([{ who: 'archive.one', deed: { count: 3, changed: 0 } }]);
	});

	it('keeps all that it had', async () => {
		await bring(
			entry(90_005, 'Polish the brass', {
				body: 'With a **soft** cloth.',
				column: 'check',
				priority: 'high',
				labels: ['render', 'ui'],
				epic: '1.0 Shine',
				comments: [{ at: '2026-10-06T09:00:00.000Z', body: 'Half of it is done.' }]
			})
		);
		const found = await readEntry(db, 90_005);
		expect(found).toMatchObject({
			is: 'there',
			entry: {
				number: 90_005,
				title: 'Polish the brass',
				typed: 'With a **soft** cloth.',
				column: 'check',
				priority: 'high',
				labels: ['render', 'ui'],
				epic: '1.0 Shine',
				at: new Date('2026-10-05T12:00:00.000Z'),
				comments: [{ at: new Date('2026-10-06T09:00:00.000Z'), typed: 'Half of it is done.' }]
			}
		});
	});

	it('names the entries it is linked to, as long as they are there', async () => {
		await bring(
			entry(90_060, 'Hang the bell', { links: [90_061, 90_062] }),
			entry(90_061, 'Buy a rope')
		);
		const found = await readEntry(db, 90_060);
		expect(found.is === 'there' && found.entry.links).toEqual([
			{ number: 90_061, title: 'Buy a rope', done: false },
			{ number: 90_062, title: undefined, done: false }
		]);
		await takeOut(db, me, 90_061, NOW);
		const later = await readEntry(db, 90_060);
		expect(later.is === 'there' && later.entry.links[0]).toEqual({
			number: 90_061,
			title: undefined,
			done: true
		});
	});

	it('follows the file when it is sent again, as long as it is there', async () => {
		const one = entry(90_064, 'Ask Ada about the sail', { labels: ['ui'] });
		await bring(one, entry(90_065, 'Wash the sail'));
		const right = { ...one, title: 'Ask about the sail', labels: [] };
		expect(await bring(right, entry(90_065, 'Wash the sail'))).toEqual(['changed', 'same']);
		expect(await readEntry(db, 90_064)).toMatchObject({
			entry: { title: 'Ask about the sail', labels: [] }
		});
		await takeOut(db, me, 90_064, NOW);
		expect(await bring(one)).toEqual(['same']);
		expect((await readEntry(db, 90_064)).is).toBe('done');
		await putBack(db, me, 90_064, NOW);
		expect(await readEntry(db, 90_064)).toMatchObject({ entry: { title: 'Ask about the sail' } });
	});

	it('takes the first one when a number is there twice', async () => {
		expect(await bring(entry(90_066, 'Once'), entry(90_066, 'Twice'))).toEqual(['new', 'same']);
		expect(await readEntry(db, 90_066)).toMatchObject({ entry: { title: 'Once' } });
	});

	it('shows its headings as headings', async () => {
		await bring(entry(90_068, 'Two parts', { body: '## What was done\n\nAll of it.' }));
		const found = await readEntry(db, 90_068);
		expect(found.is === 'there' && found.entry.written.map((one) => one.kind)).toEqual([
			'heading',
			'paragraph'
		]);
	});
});

describe('the list', () => {
	it('is found by number whatever the letters, and takes % and _ as they are', async () => {
		await bring(
			entry(90_010, 'Fill it to 100% of snake_case'),
			entry(90_011, 'Fill it to 1000 of snakeXcase')
		);
		expect(await find('av-90010')).toEqual([90_010]);
		expect(await find('#90010')).toEqual([90_010]);
		expect(await find('100%')).toEqual([90_010]);
		expect(await find('snake_case')).toEqual([90_010]);
	});

	it('is found by every word, in the title or in the text', async () => {
		await bring(
			entry(90_015, 'Mend the carpet', { body: 'The red one.' }),
			entry(90_016, 'Mend the red chair')
		);
		expect(await find('mend red')).toEqual([90_016, 90_015]);
		expect(await find('carpet red')).toEqual([90_015]);
		expect(await find('mend purple')).toEqual([]);
	});

	it('has the most urgent first, then the newest, and says how many there are', async () => {
		await bring(
			entry(90_020, 'Zinc a'),
			entry(90_021, 'Zinc b', { priority: 'urgent' }),
			entry(90_022, 'Zinc c'),
			entry(90_023, 'Zinc d', { priority: 'low' })
		);
		const all = await readArchive(db, { text: 'zinc', only: '', rows: 20 });
		expect(all.rows.map((one) => one.number)).toEqual([90_021, 90_023, 90_022, 90_020]);
		expect([all.found, all.more]).toEqual([4, false]);
		const two = await readArchive(db, { text: 'zinc', only: '', rows: 2 });
		expect([two.rows.length, two.found, two.more]).toEqual([2, 4, true]);
		expect(two.left).toBeGreaterThan(4);
	});

	it('shows a column, a label or an epic', async () => {
		await bring(
			entry(90_030, 'Tin a', { column: 'check', labels: ['tin-plate'] }),
			entry(90_031, 'Tin b', { epic: '1.0 Tin: the end' })
		);
		expect(await find('tin', 'column:check')).toEqual([90_030]);
		expect(await find('', 'label:tin-plate')).toEqual([90_030]);
		expect(await find('', 'epic:1.0 Tin: the end')).toEqual([90_031]);
		const menu = await readArchiveMenu(db);
		expect(menu.labels).toContain('tin-plate');
		expect(menu.epics).toContain('1.0 Tin: the end');
		expect(menu.columns).toContain('check');
	});

	it('is given part by part, also when one leaves meanwhile', async () => {
		const numbers = Array.from({ length: 7 }, (_, turn) => 90_070 + turn);
		await bring(...numbers.map((number) => entry(number, 'Quartz', { body: 'Cold.' })));
		const part = (after: number) =>
			readArchivePart(db, { after, rows: 3, only: '', text: 'quartz' });
		const first = await part(0);
		expect(first.entries.map((one) => one.number)).toEqual([90_070, 90_071, 90_072]);
		expect(first.next).toBe(90_072);
		expect(first.entries[0]).toEqual(entry(90_070, 'Quartz', { body: 'Cold.' }));
		await takeOut(db, me, 90_071, NOW);
		const second = await part(first.next ?? 0);
		expect(second.entries.map((one) => one.number)).toEqual([90_073, 90_074, 90_075]);
		const third = await part(second.next ?? 0);
		expect(third.entries.map((one) => one.number)).toEqual([90_076]);
		expect(third.next).toBeUndefined();
	});
});

describe('what is done', () => {
	it('leaves once, and the second person is told', async () => {
		await bring(entry(90_040, 'Sweep the attic'));
		const agent = { id: me.id, via: 'Lantern bot' };
		expect(await takeOut(db, agent, 90_040, NOW)).toBe('done');
		expect(await takeOut(db, other, 90_040, NOW)).toBe('already');
		expect(await takeOut(db, me, 99_999, NOW)).toBe('never');
		expect(await find('attic')).toEqual([]);
		expect(await readEntry(db, 90_040)).toEqual({ is: 'done', at: NOW });
		expect(await readEntry(db, 99_999)).toEqual({ is: 'never' });
		expect(await logged(90_040)).toMatchObject([
			{
				who: 'archive.one',
				via: 'Lantern bot',
				deed: { title: 'Sweep the attic', undone: false }
			}
		]);
	});

	it('is put back by who took it out, for an hour', async () => {
		await bring(entry(90_045, 'Paint the gate'));
		await takeOut(db, { id: me.id, via: 'Lantern bot' }, 90_045, NOW);
		const mine = (await readTakenOut(db, me.id, NOW)).find((one) => one.number === 90_045);
		expect(mine).toEqual({ number: 90_045, title: 'Paint the gate', at: NOW, via: 'Lantern bot' });
		expect((await readTakenOut(db, other.id, NOW)).map((one) => one.number)).not.toContain(90_045);
		expect((await readTakenOut(db, me.id, TOO_LATE)).map((one) => one.number)).not.toContain(
			90_045
		);
		expect(await putBack(db, other, 90_045, NOW)).toBe(false);
		expect(await putBack(db, me, 90_045, TOO_LATE)).toBe(false);
		expect(await putBack(db, me, 90_045, NOW)).toBe(true);
		expect(await putBack(db, me, 90_045, NOW)).toBe(false);
		expect((await readEntry(db, 90_045)).is).toBe('there');
		expect(await logged(90_045)).toMatchObject([{ deed: { undone: true } }]);
	});

	it('can leave again after it came back, with a line of its own', async () => {
		await bring(entry(90_047, 'Oil the gate'));
		await takeOut(db, me, 90_047, NOW);
		await putBack(db, me, 90_047, NOW);
		await takeOut(db, other, 90_047, new Date(NOW.getTime() + 1000));
		expect(
			(await logged(90_047)).map(({ who, deed }) => [who, 'undone' in deed && deed.undone])
		).toEqual([
			['archive.two', false],
			['archive.one', true]
		]);
	});

	it('is not put back without its words, when the hour ended just before', async () => {
		await bring(entry(90_052, 'Light the stove'));
		await takeOut(db, me, 90_052, NOW);
		await eraseTakenOut(db, TOO_LATE);
		// It was asked a moment before the hour was over, and comes after the round.
		expect(await putBack(db, me, 90_052, NOW)).toBe(false);
		expect((await readEntry(db, 90_052)).is).toBe('done');
		expect((await readTakenOut(db, me.id, NOW)).map((one) => one.number)).not.toContain(90_052);
	});

	it('loses its words after the hour, keeps its number, and never comes back', async () => {
		const one = entry(90_050, 'Mend the kite', {
			body: 'With red thread.',
			labels: ['sky'],
			epic: 'Wind',
			priority: 'high',
			links: [90_001],
			comments: [{ at: NOW.toISOString(), body: 'Blue is fine too.' }]
		});
		await bring(one);
		await takeOut(db, { id: me.id, via: 'Lantern bot' }, 90_050, NOW);
		await eraseTakenOut(db, NOW);
		expect((await readTakenOut(db, me.id, NOW)).map((each) => each.title)).toContain(
			'Mend the kite'
		);
		await eraseOld(db, TOO_LATE);
		const [kept] = await db.select().from(archivedTask).where(eq(archivedTask.number, 90_050));
		expect(kept).toMatchObject({
			title: '',
			body: '',
			labels: [],
			epic: null,
			links: [],
			comments: [],
			priority: null,
			removedAt: NOW,
			// Who did it is in the activity log.
			removedBy: null,
			via: null
		});
		expect(await bring(one)).toEqual(['same']);
		expect(await readEntry(db, 90_050)).toEqual({ is: 'done', at: NOW });
		expect(await logged(90_050)).toMatchObject([{ deed: { title: 'Mend the kite' } }]);
	});
});
