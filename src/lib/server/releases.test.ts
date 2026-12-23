import { beforeAll, beforeEach, expect, it } from 'vitest';
import type { Status } from '../board.ts';
import { newDraft, planOf, type Draft } from '../calendar.ts';
import { rightsOf } from '../roles.ts';
import { addEvent } from './calendar.ts';
import type { Database } from './db/index.ts';
import { calendarEvent, person, post, postStep } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { readCycle, readPlanned, readReleaseDays } from './releases.ts';
import { moveTo, startWork } from './steps.ts';

let db: Database;
let dev: { id: string; username: string; role: 'developer'; rights: ReturnType<typeof rightsOf> };
const NOW = new Date('2027-01-11T12:00:00Z');

beforeAll(async () => {
	db = await openForTests();
	const [made] = await db
		.insert(person)
		.values({ username: 'dev.test', role: 'developer' })
		.returning({ id: person.id });
	dev = {
		id: made?.id ?? '',
		username: 'dev.test',
		role: 'developer',
		rights: rightsOf('developer')
	};
}, 60_000);
beforeEach(async () => {
	await db.delete(calendarEvent);
	await db.delete(post);
});

async function plan(day: string, some: Partial<Draft> = {}) {
	const read = planOf({ ...newDraft(day, 'release'), ...some });
	if ('wrong' in read) throw new Error(read.wrong);
	await addEvent(db, dev, read.plan);
}
const texts = (days: Date[]) => days.map((day) => day.toISOString());

it('takes the cycle from the calendar', async () => {
	expect(await readCycle(db, NOW)).toBeUndefined();
	// A meeting is no release.
	await plan('2027-01-12', { kind: 'meeting', repeat: 'never' });
	expect(await readCycle(db, NOW)).toBeUndefined();

	await plan('2027-01-07');
	const cycle = await readCycle(db, NOW);
	expect(cycle?.release.at.toISOString()).toBe('2027-01-21T20:00:00.000Z');
	expect(cycle?.candidate.toISOString()).toBe('2027-01-14T20:00:00.000Z');
	expect(cycle?.opens.toISOString()).toBe('2027-01-07T20:00:00.000Z');
	// Someone far away reads the same moments on their own days.
	const theirs = await readCycle(db, NOW, 'Asia/Tokyo');
	expect(theirs?.release).toMatchObject({ from: '2027-01-22', hour: '05:00' });
	expect(theirs?.candidate).toEqual(cycle?.candidate);
});

it('gives the days a freeze can last until', async () => {
	const usual = ['2027-01-14', '2027-01-21', '2027-01-28'].map((day) => `${day}T20:00:00.000Z`);
	expect(texts(await readReleaseDays(db, undefined, NOW))).toEqual(usual);

	await plan('2027-01-07');
	const planned = ['2027-01-21', '2027-02-04', '2027-02-18'].map((day) => `${day}T20:00:00.000Z`);
	expect(texts(await readReleaseDays(db, null, NOW))).toEqual(planned);
	expect(texts(await readReleaseDays(db, new Date(planned[1] ?? ''), NOW))).toEqual(planned);
	// The one of before the calendar changed.
	expect(texts(await readReleaseDays(db, new Date(usual[0] ?? ''), NOW))).toEqual([
		usual[0],
		...planned
	]);
});

it('lists what the team said yes to, the newest yes first', async () => {
	async function add(title: string, status: Status, hidden = false) {
		const [made] = await db
			.insert(post)
			.values({
				kind: 'idea',
				title,
				body: 'x',
				status,
				authorId: dev.id,
				hidden: hidden ? 'rejected' : null
			})
			.returning({ id: post.id });
		return made?.id ?? 0;
	}
	await add('Old yes', 'planned');
	const taken = await add('Taken', 'review');
	await add('Finished', 'released');
	await add('Out of sight', 'planned', true);
	await add('New', 'review');
	await moveTo(db, 'ideas', taken, dev, { from: 'review', to: 'planned' });
	await startWork(db, 'ideas', taken, dev, { project: 'Aurora-Viewer/Made-Up' });

	const { count, newest } = await readPlanned(db, 20);
	expect(newest.map(({ title }) => title)).toEqual(['Taken', 'Old yes']);
	expect(count).toBe(2);
	expect((await readPlanned(db, 1)).newest).toHaveLength(1);
	expect(await db.select().from(postStep)).not.toHaveLength(0);
});
