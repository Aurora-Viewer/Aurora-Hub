import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Status } from '../board.ts';
import { rightsOf } from '../roles.ts';
import { markAllRead, markRead, readBell } from './bell.ts';
import { setFollow, setVote } from './board.ts';
import { addComment, readComments, setHelped } from './comments.ts';
import type { Database } from './db/index.ts';
import { person, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { moveTo, postUpdate, takeBack } from './steps.ts';

let db: Database;
let turn = 0;
let nova: string;
let team: string;
/** nova's problem, and two people of its own for each test. */
let id: number;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

async function newPerson(name: string) {
	const [one] = await db
		.insert(person)
		.values({ username: `${name}${String(++turn)}.test`, role: 'founder' })
		.returning({ id: person.id });
	return one?.id ?? '';
}

beforeEach(async () => {
	nova = await newPerson('nova');
	team = await newPerson('team');
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Slow doors', body: 'x', authorId: nova })
		.returning({ id: post.id });
	id = made?.id ?? 0;
});

/** Two things in the same millisecond have no order. */
const moment = () => new Promise((done) => setTimeout(done, 2));

const move = async (from: Status, to: Status, why?: string, who = team) => {
	await moment();
	const releasedIn = to === 'released' ? '0.9.17' : undefined;
	const by = { id: who, rights: rightsOf('founder') };
	const done = await moveTo(db, 'problems', id, by, { from, to, why, releasedIn });
	return 'step' in done ? done.step : 0;
};
const ask = async (body: string) => {
	await moment();
	return addComment(db, 'problems', id, team, body, [], { question: true });
};
const update = async (text: string) => {
	await moment();
	return postUpdate(db, 'problems', id, { id: team }, text);
};
const readNow = async () => {
	await moment();
	await markRead(db, nova, id, new Date());
};
const pinned = async () => (await readComments(db, id, 10)).pinned;
const news = async (who = nova) => (await readBell(db, who)).map((row) => row.news);
const status = (now: Status, more = {}) => ({ what: 'status', status: now, ...more });
const later = () => new Date(Date.now() + 1000);

describe('the bell', () => {
	it('tells the author, whoever voted and whoever follows, and nobody else', async () => {
		const [voter, follower, stranger] = [
			await newPerson('voter'),
			await newPerson('follower'),
			await newPerson('stranger')
		];
		await setVote(db, 'problems', id, voter, true);
		await setFollow(db, 'problems', id, follower, true);
		await move('new', 'planned');
		for (const one of [nova, voter, follower]) {
			expect(await readBell(db, one)).toMatchObject([
				{ id, kind: 'problem', title: 'Slow doors', unread: true, news: [status('planned')] }
			]);
		}
		expect(await news(stranger)).toEqual([]);
		// Not what they did themselves.
		expect(await news(team)).toEqual([]);
	});

	it('is quiet once someone does not follow any more, even their own post', async () => {
		await move('new', 'planned');
		await setFollow(db, 'problems', id, nova, false);
		expect(await news()).toEqual([]);
	});

	it('does not tell what happened before they came', async () => {
		await move('new', 'planned');
		const late = await newPerson('late');
		await setVote(db, 'problems', id, late, true);
		expect(await news(late)).toEqual([]);
		await move('planned', 'working');
		expect(await news(late)).toMatchObject([[status('working')]]);
	});

	it('says one thing for each post, the most important first', async () => {
		await update('Looking good');
		await move('new', 'planned');
		await move('planned', 'working');
		expect(await news()).toMatchObject([
			[status('working'), { what: 'update', text: 'Looking good' }]
		]);
		await ask('Which doors?');
		expect(await news()).toMatchObject([[{ what: 'question' }, status('working')]]);
	});

	it('gives the reason and the version', async () => {
		await move('new', 'declined', 'Doors are slow.');
		expect(await news()).toMatchObject([[status('declined', { why: 'Doors are slow.' })]]);
		await move('declined', 'review');
		await move('review', 'released');
		expect(await news()).toMatchObject([[status('released', { releasedIn: '0.9.17' })]]);
	});

	it('forgets what was taken back', async () => {
		const step = await move('new', 'planned');
		await takeBack(db, 'problems', id, step, team);
		expect(await news()).toEqual([]);
	});

	it('forgets a question once an answer helped, and thanks its author', async () => {
		await ask('Which doors?');
		const question = (await pinned())?.id;
		const juniper = await newPerson('juniper');
		await addComment(db, 'problems', id, juniper, 'All', [], { answerTo: question });
		// Whoever asked hears about the answers.
		expect(await news(team)).toMatchObject([
			[{ what: 'answer', by: expect.stringMatching(/^juniper/) as string, more: 0 }]
		]);
		await setHelped(db, id, (await pinned())?.answers?.[0]?.id ?? 0, team, true);
		expect(await news()).toEqual([]);
		expect(await news(juniper)).toMatchObject([[{ what: 'helped' }]]);
	});
});

describe('what was read', () => {
	it('stays in the bell, with its newest news, until something else happens', async () => {
		await update('One');
		await move('new', 'planned');
		await readNow();
		expect(await readBell(db, nova)).toMatchObject([{ unread: false, news: [status('planned')] }]);
		await move('planned', 'working');
		expect(await readBell(db, nova)).toMatchObject([{ unread: true, news: [status('working')] }]);
	});

	it('is never taken back by a page left open', async () => {
		await move('new', 'planned');
		await readNow();
		await markRead(db, nova, id, new Date(0));
		expect(await readBell(db, nova)).toMatchObject([{ unread: false }]);
	});

	it('can be everything at once, and Undo', async () => {
		await move('new', 'planned');
		const before = await markAllRead(db, nova, later());
		expect(before).toBeNull();
		expect(await readBell(db, nova)).toMatchObject([{ unread: false }]);
		await markAllRead(db, nova, before);
		expect(await readBell(db, nova)).toMatchObject([{ unread: true }]);
	});

	it('needs a post', async () => {
		await markRead(db, nova, 999_999_999, new Date());
		expect(await readBell(db, nova)).toEqual([]);
	});
});
