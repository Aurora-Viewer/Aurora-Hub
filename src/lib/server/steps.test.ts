import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Status } from '../board.ts';
import { UNDO_LASTS } from '../progress.ts';
import { rightsOf, type Holder } from '../roles.ts';
import { readBoard, readPost } from './board.ts';
import type { Database } from './db/index.ts';
import { person, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { moveTo, postUpdate, readSteps, takeBack, type Move } from './steps.ts';

let db: Database;
const people = {} as Record<'founder' | 'moderator' | 'resident', Holder & { id: string }>;
/** A problem of its own for each test. */
let id: number;

beforeAll(async () => {
	db = await openForTests();
	for (const role of ['founder', 'moderator', 'resident'] as const) {
		const [one] = await db
			.insert(person)
			.values({ username: `${role}.test`, role })
			.returning({ id: person.id });
		people[role] = { id: one?.id ?? '', rights: rightsOf(role) };
	}
}, 60_000);

beforeEach(async () => {
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Zebra crossing', body: 'x' })
		.returning({ id: post.id });
	id = made?.id ?? 0;
});

const now = new Date('2026-06-15T12:00:00Z');
const move = (from: Status, to: Status, more: Partial<Move> = {}, who = people.founder) =>
	moveTo(db, 'problems', id, who, { from, to, ...more }, now);
const status = async () => (await readPost(db, 'problems', id))?.status;
const stepOf = (done: Awaited<ReturnType<typeof move>>) => ('step' in done ? done.step : 0);
const back = (step: number, who = people.founder, at = now) =>
	takeBack(db, 'problems', id, step, who.id, at);

describe('a status', () => {
	it('is kept with its date, without the name of who did it', async () => {
		await move('new', 'review');
		await move('review', 'working');
		expect(await status()).toBe('working');
		const steps = await readSteps(db, id, people.moderator.id);
		expect(steps).toMatchObject([
			{ status: 'review', at: now, mine: false },
			{ status: 'working', at: now, mine: false }
		]);
		expect(JSON.stringify(steps)).not.toContain(people.founder.id);
		expect((await readSteps(db, id, people.founder.id))[0]).toMatchObject({ mine: true });
	});

	it('is not changed by someone who has no right to', async () => {
		expect(await move('new', 'review', {}, people.resident)).toEqual({ refused: 'not-theirs' });
		expect(await move('new', 'planned', {}, people.moderator)).toEqual({ refused: 'not-theirs' });
		expect(await status()).toBe('new');
		expect(await readSteps(db, id)).toEqual([]);
	});

	it('is not changed twice, when two people press at the same time', async () => {
		const both = await Promise.all([move('new', 'review'), move('new', 'planned')]);
		expect(both.filter((done) => 'step' in done)).toHaveLength(1);
		expect(both).toContainEqual({ refused: 'changed' });
	});

	it('needs a post, in its own list', async () => {
		const elsewhere = moveTo(db, 'ideas', id, people.founder, { from: 'new', to: 'review' });
		expect(await elsewhere).toEqual({ refused: 'gone' });
		expect(await postUpdate(db, 'ideas', id, people.founder.id, 'Hi')).toBeUndefined();
	});

	it('keeps the version when it is released, and only then', async () => {
		await move('new', 'released', { releasedIn: '0.9.17' });
		expect(await readPost(db, 'problems', id)).toMatchObject({ releasedIn: '0.9.17' });
		await move('released', 'released', { releasedIn: '0.9.18' });
		expect(await readPost(db, 'problems', id)).toMatchObject({ releasedIn: '0.9.18' });
		await move('released', 'working');
		expect(await readPost(db, 'problems', id)).toMatchObject({ releasedIn: null });
	});
});

describe('"Not planned"', () => {
	const search = { text: 'zebra crossing', sort: 'new', rows: 1 } as const;

	it('gives its reason wherever the post is shown', async () => {
		await move('new', 'declined', { why: 'No zebras here.' });
		const { posts } = await readBoard(db, 'problems', search);
		expect(posts).toMatchObject([{ id, status: 'declined', whyNot: 'No zebras here.' }]);
	});

	it('can be opened again, then refused for another reason', async () => {
		await move('new', 'declined', { why: 'One' });
		await move('declined', 'review');
		expect((await readBoard(db, 'problems', search)).posts).toMatchObject([{ whyNot: null }]);
		await move('review', 'declined', { why: 'Two' });
		expect((await readBoard(db, 'problems', search)).posts).toMatchObject([{ whyNot: 'Two' }]);
	});

	it('cannot be without a reason', async () => {
		await expect(move('new', 'declined')).rejects.toThrow();
		expect(await status()).toBe('new');
	});
});

describe('Undo', () => {
	it('gives the status of before, with its version', async () => {
		await move('new', 'released', { releasedIn: '0.9.17' });
		const step = stepOf(await move('released', 'working'));
		expect(await back(step)).toEqual({ status: 'working', text: null });
		expect(await readPost(db, 'problems', id)).toMatchObject({
			status: 'released',
			releasedIn: '0.9.17'
		});
	});

	it('gives the reason back, to write it better', async () => {
		const step = stepOf(await move('new', 'declined', { why: 'Oops' }));
		expect(await back(step)).toEqual({ status: 'declined', text: 'Oops' });
		expect(await status()).toBe('new');
		expect(await back(step)).toBeUndefined();
	});

	it('is for the newest step, an hour long, and for whoever did it', async () => {
		const first = stepOf(await move('new', 'review'));
		const second = stepOf(await move('review', 'working'));
		expect(await back(first)).toBeUndefined();
		expect(await back(second, people.moderator)).toBeUndefined();
		const late = new Date(now.getTime() + UNDO_LASTS + 1);
		expect(await back(second, people.founder, late)).toBeUndefined();
		expect(await back(second)).toBeDefined();
		expect(await status()).toBe('review');
	});

	it('takes an update back, and leaves the status alone', async () => {
		await move('new', 'working');
		const update = await postUpdate(db, 'problems', id, people.moderator.id, 'We see it', now);
		expect(await back(update?.step ?? 0, people.moderator)).toEqual({
			status: null,
			text: 'We see it'
		});
		expect(await status()).toBe('working');
		expect(await readSteps(db, id)).toHaveLength(1);
	});
});
