import { eq, inArray } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { rightsOf, type Role } from '../roles.ts';
import { readBell, readFresh } from './bell.ts';
import { readToBlock } from './blocks.ts';
import { readBoard, readPost, setFollow, setVote } from './board.ts';
import { giveBackWritten } from './brought.ts';
import { readComments, readOneComment } from './comments.ts';
import type { Database } from './db/index.ts';
import { aiLook, comment, person, post, vote } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { setCommentHidden, setPostHidden } from './hiding.ts';
import {
	countWaiting,
	mergePosts,
	readMerged,
	readPair,
	readQueue,
	undoDecision
} from './moderation.ts';
import { correctPost } from './posting.ts';
import { collectData, deleteAccount } from './profile.ts';
import { addReport, type ReportedThing } from './reports.ts';
import { findClosest, findSimilar } from './similar.ts';
import { moveTo } from './steps.ts';
import { wordsToKeep } from './words.ts';
import { readMyWork } from './work.ts';

// What was written before the hub, on Fider and on GitHub: who signs it, how its votes count, and how
// it goes back to its author.

let db: Database;
let turn = 0;
const DAY = 24 * 60 * 60 * 1000;
/** From now, so that what the bell reads comes after what the tests write. */
const later = (more: number) => new Date(Date.now() + more);

interface Someone {
	id: string;
	username: string;
	role: Role;
	rights: ReturnType<typeof rightsOf>;
}
async function newPerson(role: Role = 'resident'): Promise<Someone> {
	const username = `brought${String(++turn)}.test`;
	const [one] = await db.insert(person).values({ username, role }).returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}

/** A problem as the import writes it, from Fider unless it says otherwise. */
async function bring(more: Partial<typeof post.$inferInsert> = {}): Promise<number> {
	const { title = `Slow doors ${String(++turn)}`, body = 'x' } = more;
	const [made] = await db
		.insert(post)
		.values({
			kind: 'problem',
			source: 'fider',
			sourceNumber: ++turn,
			createdAt: later(-30 * DAY),
			...wordsToKeep(title, body),
			...more,
			title,
			body
		})
		.returning({ id: post.id });
	return made?.id ?? 0;
}
async function say(postId: number, more: Partial<typeof comment.$inferInsert> = {}) {
	const [made] = await db
		.insert(comment)
		.values({ postId, body: 'Here too', source: 'fider', createdAt: later(-20 * DAY), ...more })
		.returning({ id: comment.id });
	return made?.id ?? 0;
}
const giveBack = (to: Someone, account: number, now = new Date()) =>
	db.transaction((step) => giveBackWritten(step, to.id, account, now));

const read = (id: number, viewer?: Someone) => readPost(db, 'problems', id, viewer?.id, true);
const votes = async (id: number) => (await read(id))?.votes;
const oldVotes = async (id: number) =>
	(await db.select({ old: post.oldVotes }).from(post).where(eq(post.id, id)))[0]?.old;
const everything = async () => ({
	posts: await db.select().from(post).orderBy(post.id),
	votes: await db
		.select({ at: vote.postId, by: vote.personId })
		.from(vote)
		.orderBy(vote.postId, vote.personId),
	comments: await db.select().from(comment).orderBy(comment.id)
});

let moderator: Someone;
let founder: Someone;
let me: Someone;
/** The number of my GitHub account. */
let account: number;

beforeAll(async () => {
	db = await openForTests();
	[moderator, founder] = [await newPerson('moderator'), await newPerson('founder')];
}, 60_000);

beforeEach(async () => {
	await db.delete(post);
	me = await newPerson();
	account = ++turn;
});

const merge = async (id: number, into: number, now = new Date()) => {
	const done = await mergePosts(db, moderator, id, into, now);
	expect(done).toMatchObject({ what: 'merge' });
	return done?.id ?? 0;
};

describe('who signs what was written before', () => {
	it('is the board it was on, the team, or its author once there is one', async () => {
		const author = { authorId: me.id };
		for (const [more, signed] of [
			[{}, { author: null, origin: 'fider', fromTeam: false }],
			[{ source: 'github' }, { author: null, origin: 'github', fromTeam: false }],
			[{ byTeam: true }, { author: null, origin: 'team', fromTeam: true }],
			[author, { author: me.username, origin: null, fromTeam: false }],
			[
				{ ...author, byTeam: true },
				{ author: me.username, origin: null, fromTeam: true }
			],
			// Someone who deleted their account.
			[{ source: null }, { author: null, origin: null, fromTeam: false }]
		] as const) {
			const id = await bring(more);
			const said = await say(id, more);
			expect(await read(id)).toMatchObject(signed);
			expect((await readComments(db, id, 10)).rows).toMatchObject([signed]);
			expect(await readOneComment(db, said)).toMatchObject(signed);
		}
	});

	it('keeps moderators from what the team wrote, and not from the rest', async () => {
		const [theirs, other] = [await bring({ byTeam: true }), await bring()];
		for (const [id, came] of [
			[theirs, 'not-theirs'],
			[other, 'done']
		] as const) {
			const commentId = await say(id, { byTeam: id === theirs });
			expect(await setCommentHidden(db, moderator, id, commentId, true)).toBe(came);
			expect(await setPostHidden(db, moderator, 'problems', id, true)).toBe(came);
		}
		expect(await setPostHidden(db, founder, 'problems', theirs, true)).toBe('done');
	});

	it('leaves a report about the team to whoever answers for it', async () => {
		const [theirs, other] = [await bring({ byTeam: true }), await bring()];
		const commentId = await say(other, { byTeam: true });
		const report = { fault: 'rude', words: undefined } as const;
		const tell = (by: Someone, about: ReportedThing) =>
			addReport(db, by, 'problems', about, report);
		expect(await tell(me, { postId: theirs })).toBe('done');
		expect(await tell(me, { postId: other, commentId })).toBe('done');
		expect(await countWaiting(db, moderator)).toBe(0);
		expect(await countWaiting(db, founder)).toBe(2);
		// A moderator hides what they may hide: there is nothing to report.
		expect(await tell(moderator, { postId: other })).toBe('not-theirs');
	});

	it('is the same for what the AI finds, and nobody can be blocked for it', async () => {
		const [theirs, other] = [await bring({ byTeam: true }), await bring()];
		await db
			.insert(aiLook)
			.values([theirs, other].map((postId) => ({ postId, spam: 'It sells.' })));
		const { count, now } = await readQueue(db, moderator);
		expect(count).toBe(1);
		expect(now).toMatchObject({ id: other, item: { is: 'spam', post: { origin: 'fider' } } });
		expect(await readToBlock(db, founder, { post: other })).toBeUndefined();
	});
});

describe('the votes from before', () => {
	it('count with those from here, once and everywhere', async () => {
		const title = 'Paper lanterns flicker';
		const id = await bring({ title, oldVotes: 3 });
		const less = await bring({ title: 'Paper boats sink', oldVotes: 4 });
		for (let more = 0; more < 2; more += 1)
			await setVote(db, 'problems', id, (await newPerson()).id, true);
		await setVote(db, 'problems', id, me.id, true);
		await setVote(db, 'problems', id, me.id, false);

		expect(await votes(id)).toBe(5);
		const { posts } = await readBoard(db, 'problems', { text: '', sort: 'popular', rows: 10 });
		expect(posts.map((row) => [row.id, row.votes])).toEqual([
			[id, 5],
			[less, 4]
		]);
		expect(await findSimilar(db, { kind: 'problem', title })).toMatchObject([{ id, votes: 5 }]);
		// Both have one of the words: the most wanted comes first.
		expect(await findClosest(db, 'problem', 'paper')).toMatchObject([{ id }, { id: less }]);
		expect(await readPair(db, less, id, me.id)).toMatchObject({
			stays: { id },
			goes: { id: less }
		});
	});

	it('say what comes first in what there is to do', async () => {
		const planned = { status: 'planned' } as const;
		const [some, many] = [await bring({ ...planned, oldVotes: 1 }), await bring(planned)];
		const most = await bring({ ...planned, oldVotes: 9 });
		for (let more = 0; more < 3; more += 1)
			await setVote(db, 'problems', many, (await newPerson()).id, true);
		const { free } = await readMyWork(db, founder, 10);
		const ids = free?.rows.filter((row) => row.kind !== 'task').map((row) => row.id);
		expect(ids).toEqual([most, many, some]);
	});
});

describe('a merge of what was written before', () => {
	it('brings the old votes along, and Undo takes exactly them back', async () => {
		const [id, into] = [await bring({ oldVotes: 4 }), await bring({ oldVotes: 10 })];
		await setVote(db, 'problems', id, me.id, true);
		const before = await everything();
		const done = await merge(id, into);
		expect([await votes(into), await oldVotes(into)]).toEqual([15, 14]);
		await setVote(db, 'problems', into, (await newPerson()).id, true);
		expect(await undoDecision(db, moderator, done)).toMatchObject({ what: 'merge' });
		expect([await votes(id), await votes(into)]).toEqual([5, 11]);
		const after = await everything();
		expect({ ...after, votes: [] }).toEqual({ ...before, votes: [] });
	});

	it('tells its author, when there is one to tell', async () => {
		const into = await bring();
		for (const authorId of [null, me.id]) {
			const done = await mergePosts(db, moderator, await bring({ authorId }), into);
			expect(done).toMatchObject({ what: 'merge', hasAuthor: authorId !== null });
		}
	});

	it('of a post that already holds another one goes and comes back whole', async () => {
		const [a, b, c] = [
			await bring({ oldVotes: 1 }),
			await bring({ oldVotes: 20 }),
			await bring({ oldVotes: 300 })
		];
		const before = await everything();
		const first = await merge(a, b);
		const second = await merge(b, c);
		expect(await votes(c)).toBe(321);
		await undoDecision(db, moderator, second);
		expect([await votes(b), await votes(c)]).toEqual([21, 300]);
		await undoDecision(db, moderator, first);
		expect(await everything()).toEqual(before);
	});

	it('keeps who signed it, on the comment with its text too', async () => {
		const into = await bring();
		const id = await bring({ source: 'github', sourceAccount: account });
		const team = await bring({ byTeam: true });
		await merge(id, into);
		await merge(team, into);
		const kept = await db
			.select({
				source: comment.source,
				byTeam: comment.byTeam,
				sourceAccount: comment.sourceAccount,
				sourceNumber: comment.sourceNumber
			})
			.from(comment)
			.where(eq(comment.postId, into))
			.orderBy(comment.id);
		const plain = { sourceNumber: null, sourceAccount: null };
		expect(kept).toEqual([
			{ ...plain, source: 'github', byTeam: false, sourceAccount: account },
			{ ...plain, source: 'fider', byTeam: true }
		]);
		expect(await readMerged(db, into, undefined)).toMatchObject([
			{ id: team, author: null, origin: 'team' },
			{ id, author: null, origin: 'github' }
		]);
	});
});

describe('whoever links their GitHub account', () => {
	const mine = (more: Partial<typeof post.$inferInsert> = {}) =>
		bring({ source: 'github', sourceAccount: account, ...more });

	it('gets back what it wrote, wherever it came from, and nothing else', async () => {
		const [id, moved] = [await mine(), await mine({ source: 'fider' })];
		const other = await mine({ sourceAccount: account + 1_000_000 });
		const someone = await newPerson();
		const taken = await mine({ authorId: someone.id });
		const said = await say(other, { source: 'github', sourceAccount: account });
		await giveBack(me, account);
		for (const one of [id, moved]) {
			expect(await read(one, me)).toMatchObject({ author: me.username, mine: true, voted: true });
		}
		expect(await read(other, me)).toMatchObject({ author: null, mine: false, voted: false });
		expect(await read(taken, me)).toMatchObject({ author: someone.username, mine: false });
		expect(await readOneComment(db, said)).toMatchObject({ author: me.username, origin: null });
		// The hub needs the number of their account on them no longer.
		const left = await db
			.select({ account: post.sourceAccount })
			.from(post)
			.where(inArray(post.id, [id, moved]));
		expect(left).toEqual([{ account: null }, { account: null }]);
	});

	it('has their vote in the place of an old one, never under zero', async () => {
		const [id, none] = [await mine({ oldVotes: 4 }), await mine({ oldVotes: 0 })];
		await giveBack(me, account);
		expect([await votes(id), await oldVotes(id)]).toEqual([4, 3]);
		expect([await votes(none), await oldVotes(none)]).toEqual([1, 0]);
		// Nothing is left to give back.
		await giveBack(me, account);
		expect([await votes(id), await votes(none)]).toEqual([4, 1]);
	});

	it('keeps the vote they already had here', async () => {
		const id = await mine({ oldVotes: 4 });
		await setVote(db, 'problems', id, me.id, true);
		await giveBack(me, account);
		expect([await votes(id), await oldVotes(id)]).toEqual([5, 4]);
	});

	it('gets back what was merged or hidden meanwhile, and a merge still comes undone', async () => {
		const into = await bring({ oldVotes: 10 });
		const [id, below] = [await mine({ oldVotes: 4 }), await mine({ oldVotes: 2 })];
		const hidden = await mine({ hidden: 'rejected' });
		const first = await merge(below, id);
		const second = await merge(id, into);
		expect(await votes(into)).toBe(16);
		await giveBack(me, account);

		expect(await read(hidden, me)).toMatchObject({ mine: true, hidden: 'rejected' });
		expect((await readMerged(db, into, undefined)).map((one) => one.author)).toEqual([
			me.username,
			me.username
		]);
		const said = (await readComments(db, into, 10, me.id)).rows;
		expect(said.map((one) => one.mine)).toEqual([true, true]);
		// They were counted in both: they are one person.
		expect([await votes(into), await oldVotes(into)]).toEqual([15, 14]);
		expect(await read(into, me)).toMatchObject({ mine: false, voted: true });

		await undoDecision(db, moderator, second);
		expect([await votes(into), await oldVotes(into)]).toEqual([10, 10]);
		expect(await read(into, me)).toMatchObject({ voted: false });
		expect([await votes(id), await oldVotes(id)]).toEqual([5, 4]);
		await undoDecision(db, moderator, first);
		expect([await votes(id), await oldVotes(id)]).toEqual([4, 3]);
		expect([await votes(below), await oldVotes(below)]).toEqual([2, 1]);
		for (const one of [id, below]) expect(await read(one, me)).toMatchObject({ voted: true });
	});

	it('hears nothing of what happened before, and everything after', async () => {
		const into = await bring();
		const [id, gone, hidden] = [await mine(), await mine(), await mine()];
		const move = (from: 'new' | 'review', to: 'review' | 'planned') =>
			moveTo(db, 'problems', id, founder, { from, to });
		await move('new', 'review');
		await merge(gone, into);
		await setPostHidden(db, moderator, 'problems', hidden, true);
		await giveBack(me, account, later(5));
		await new Promise((done) => setTimeout(done, 10));
		expect(await readBell(db, me.id)).toEqual([]);
		expect(await readFresh(db, me.id, later(-DAY), later(DAY))).toEqual([]);

		await move('review', 'planned');
		const news = [{ what: 'status', status: 'planned' }];
		expect(await readBell(db, me.id)).toMatchObject([{ id, unread: true, news }]);
		expect(await readFresh(db, me.id, later(-DAY), later(DAY))).toMatchObject([{ id, news }]);
		// Hidden after it was shown again: that one is for them.
		await setPostHidden(db, moderator, 'problems', hidden, false, later(1));
		await setPostHidden(db, moderator, 'problems', hidden, true, later(2));
		expect((await readBell(db, me.id)).find((row) => row.id === hidden)?.news).toMatchObject([
			{ what: 'hidden' }
		]);
	});

	it('is told about it as long as its star is on, without their vote too', async () => {
		const id = await mine();
		await giveBack(me, account);
		await setVote(db, 'problems', id, me.id, false);
		const star = async (on: boolean) => {
			await setFollow(db, 'problems', id, me.id, on);
			expect(await read(id, me)).toMatchObject({ followed: on });
			await new Promise((done) => setTimeout(done, 2));
		};
		await star(false);
		await star(true);
		await moveTo(db, 'problems', id, founder, { from: 'new', to: 'review' });
		expect(await readBell(db, me.id)).toMatchObject([{ id }]);
		await star(false);
		expect(await readBell(db, me.id)).toEqual([]);
	});

	it('can correct a post, until the team starts on it', async () => {
		const [id, started] = [await mine(), await mine({ status: 'planned' })];
		await giveBack(me, account);
		const correct = (one: number) =>
			correctPost(
				db,
				'problems',
				one,
				me.id,
				{ title: 'Doors stay open', body: 'All of them', steps: '', viewer: '', why: '' },
				{ kept: [], added: [] }
			);
		expect(await correct(id)).toBeTruthy();
		expect(await read(id)).toMatchObject({ title: 'Doors stay open', edited: true });
		expect(await correct(started)).toBeFalsy();
	});

	it('takes it with them, and leaves it without their name', async () => {
		const id = await mine({ title: 'Doors sing' });
		await giveBack(me, account);
		const data = await collectData(db, me.id, 'https://hub.example');
		expect(data?.posts).toMatchObject([{ title: 'Doors sing', cameFrom: 'github' }]);
		await deleteAccount(db, me.id);
		expect(await read(id)).toMatchObject({ author: null, origin: 'github', votes: 0 });
	});
});
