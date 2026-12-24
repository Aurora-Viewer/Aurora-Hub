import { and, eq, inArray, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MOST_SKIPPED, moderationAddress, readNumbers } from '../address.ts';
import type { Kind, Status } from '../board.ts';
import { UNMERGE_LASTS, type Reader } from '../moderation.ts';
import { UNDO_LASTS } from '../progress.ts';
import { can, rightsOf, type Role } from '../roles.ts';
import { SETTING_NAMES, SETTINGS } from '../settings.ts';
import { plainText } from '../writing/written.ts';
import { readBell } from './bell.ts';
import { readBoard, readPost, setFollow, setVote } from './board.ts';
import { addComment, readComments } from './comments.ts';
import type { Database } from './db/index.ts';
import { aiLook, comment, follow, lookAlike, person, post, setting, vote } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import {
	countWaiting,
	decideHeld,
	keepApart,
	mergePosts,
	readDoubles,
	readHold,
	readMerged,
	readPair,
	readQueue,
	undoDecision,
	whereIsNow
} from './moderation.ts';
import { readPicture } from './pictures.ts';
import { addPost } from './posting.ts';
import { setSetting } from './settings.ts';
import { findSimilar } from './similar.ts';
import { moveTo } from './steps.ts';

let db: Database;
let turn = 0;
const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-06-15T12:00:00Z');
const later = (more: number) => new Date(now.getTime() + more);

type Someone = Reader & { id: string };
const holder = (role: Role): Reader => ({ role, rights: rightsOf(role) });
let moderator: Someone;
let author: Someone;

async function newPerson(
	role: Role = 'resident',
	account: Partial<typeof person.$inferInsert> = {}
) {
	const [one] = await db
		.insert(person)
		.values({ username: `person${String(++turn)}.test`, role, ...account })
		.returning({ id: person.id });
	return { id: one?.id ?? '', ...holder(role) };
}

const file = new Uint8Array([1, 2, 3]);
const drawn = { adult: false, width: 2, height: 1, large: file, small: file, blurred: file };

interface Written {
	title?: string;
	body?: string;
	kind?: Kind;
	held?: boolean;
	by?: Someone;
	pictures?: (typeof drawn)[];
}
const write = ({
	title = `Something ${String(++turn)}`,
	body = 'x',
	kind = 'problem',
	held = false,
	by = author,
	pictures = []
}: Written = {}) =>
	addPost(db, by.id, { kind, title, body, steps: '', viewer: '', why: '' }, pictures, { held });

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	// Each test has a queue of its own.
	await db.delete(post);
	moderator = await newPerson('moderator');
	author = await newPerson();
});

const read = (id: number, viewer?: Someone) =>
	readPost(db, 'problems', id, viewer?.id, can(viewer, 'moderation'));

describe('who waits', () => {
	const born = (days: number) =>
		later(-days * DAY)
			.toISOString()
			.slice(0, 10);
	const hold = async (role: Role, account: Partial<typeof person.$inferInsert>) =>
		(await readHold(db, (await newPerson(role, account)).id, now)).held;

	it('is a new account with no payment info on file', async () => {
		expect(await hold('resident', { born: born(1), paymentInfo: false })).toBe(true);
		expect(
			await hold('resident', { born: born(SETTINGS['hold-days'].usual), paymentInfo: false })
		).toBe(false);
		expect(await hold('resident', { born: born(1), paymentInfo: true })).toBe(false);
		expect(await hold('tester', { born: born(1), paymentInfo: false })).toBe(false);
	});

	it('is nobody when Second Life did not say', async () => {
		expect(await hold('resident', {})).toBe(false);
		expect(await hold('resident', { born: born(1) })).toBe(false);
		expect(await hold('resident', { paymentInfo: false })).toBe(false);
	});

	it('writes a few posts at most, until one is published', async () => {
		const newcomer = await newPerson('resident', { born: born(1), paymentInfo: false });
		const ids = [];
		for (let i = 0; i < SETTINGS['most-waiting'].usual; i++) {
			expect(await readHold(db, newcomer.id, now)).toEqual({ held: true, full: false });
			ids.push(await write({ held: true, by: newcomer }));
		}
		expect(await readHold(db, newcomer.id, now)).toEqual({ held: true, full: true });
		const done = await decideHeld(db, moderator, ids[0] ?? 0, 'publish', now);
		expect(await readHold(db, newcomer.id, now)).toEqual({ held: false, full: false });
		await undoDecision(db, moderator, done?.id ?? 0, now);
		expect(await readHold(db, newcomer.id, now)).toEqual({ held: true, full: true });
	});

	it('is as many people, and as many posts, as the founders say', async () => {
		const founder = await newPerson('founder');
		const newcomer = await newPerson('resident', { born: born(10), paymentInfo: false });
		const wait = () => readHold(db, newcomer.id, now);
		expect(await wait()).toEqual({ held: false, full: false });
		await setSetting(db, founder, 'hold-days', 14);
		await setSetting(db, founder, 'most-waiting', 1);
		expect(await wait()).toEqual({ held: true, full: false });
		await write({ held: true, by: newcomer });
		expect(await wait()).toEqual({ held: true, full: true });
		await setSetting(db, founder, 'hold-days', 0);
		expect(await wait()).toEqual({ held: false, full: false });
		await db.delete(setting).where(inArray(setting.name, SETTING_NAMES));
	});
});

describe('a post that waits', () => {
	it('is for its author and the moderators only', async () => {
		const id = await write({ held: true, title: 'Purple teapots', pictures: [drawn] });
		expect(await read(id)).toBeUndefined();
		expect(await read(id, await newPerson())).toBeUndefined();
		expect(await read(id, author)).toMatchObject({ hidden: 'held', mine: true });
		const seen = await read(id, moderator);
		expect(seen).toMatchObject({ hidden: 'held', mine: false });

		const picture = seen?.pictures[0]?.id ?? '';
		expect(await readPicture(db, picture, 'small')).toBeUndefined();
		expect(await readPicture(db, picture, 'small', author.id)).toBeDefined();
		expect(await readPicture(db, picture, 'small', moderator.id, true)).toBeDefined();

		const all = await readBoard(db, 'problems', { text: 'purple teapots', sort: 'new', rows: 10 });
		expect(all.posts).toEqual([]);
		expect(await findSimilar(db, { kind: 'problem', title: 'Purple teapots' })).toEqual([]);
		const other = await newPerson();
		expect(await setVote(db, 'problems', id, other.id, true)).toBe(false);
		expect(await setFollow(db, 'problems', id, other.id, true)).toBe(false);
		expect(await addComment(db, 'problems', id, other.id, 'Hi', [])).toBe(false);
	});

	it('is published, and its author is told', async () => {
		const id = await write({ held: true });
		const done = await decideHeld(db, moderator, id, 'publish', now);
		expect(done).toMatchObject({ what: 'publish', post: { id }, other: null });
		expect(await read(id)).toMatchObject({ hidden: null });
		expect(await readBell(db, author.id)).toMatchObject([{ id, news: [{ what: 'published' }] }]);
		expect(await readBell(db, moderator.id)).toEqual([]);
		// Someone else was as fast.
		expect(await decideHeld(db, moderator, id, 'reject', now)).toBeUndefined();
	});

	it('is refused, and only its author still sees it', async () => {
		const id = await write({ held: true });
		await decideHeld(db, moderator, id, 'reject', now);
		expect(await read(id)).toBeUndefined();
		expect(await read(id, author)).toMatchObject({ hidden: 'rejected' });
		expect(await readBell(db, author.id)).toMatchObject([{ id, news: [{ what: 'rejected' }] }]);
		expect(await countWaiting(db, moderator)).toBe(0);
	});

	it('waits again after Undo, for an hour and for whoever decided', async () => {
		const id = await write({ held: true });
		const { id: done = 0 } = (await decideHeld(db, moderator, id, 'reject', now)) ?? {};
		expect(await undoDecision(db, await newPerson('founder'), done, now)).toBeUndefined();
		expect(await undoDecision(db, moderator, done, later(UNDO_LASTS + 1))).toBeUndefined();
		expect(await undoDecision(db, moderator, done, now)).toMatchObject({ what: 'reject' });
		expect(await undoDecision(db, moderator, done, now)).toBeUndefined();
		expect(await read(id, moderator)).toMatchObject({ hidden: 'held' });
		expect(await readBell(db, author.id)).toEqual([]);
	});
});

describe('the queue', () => {
	const at = async (skipped?: number[], who = moderator) => {
		const { count, now: here, next } = await readQueue(db, who, skipped, now);
		return { count, id: here?.id, is: here?.item.is, next };
	};

	it('is empty when nothing waits', async () => {
		await write();
		expect(await at()).toEqual({ count: 0, id: undefined, is: undefined, next: undefined });
	});

	it('gives the oldest first, and those that were skipped last', async () => {
		const [a, b, c] = [
			await write({ held: true, title: 'One' }),
			await write({ held: true, title: 'Two' }),
			await write({ held: true, title: 'Three' })
		];
		expect(await at()).toEqual({ count: 3, id: a, is: 'new-account', next: 'Two' });
		expect(await at([a])).toMatchObject({ id: b, next: 'Three' });
		expect(await at([a, b])).toMatchObject({ id: c, next: 'One' });
		// Everything was skipped: it starts again.
		expect(await at([a, b, c])).toMatchObject({ id: a, next: 'Two' });
		expect(await at([a, b, c, a])).toMatchObject({ id: b });
	});

	it('says how old the account is', async () => {
		const by = await newPerson('resident', { born: '2026-06-12', paymentInfo: false });
		await write({ held: true, by });
		expect((await readQueue(db, moderator, [], now)).now?.item).toMatchObject({ days: 3 });
	});

	it('asks once about two posts that look the same, whoever may merge them', async () => {
		const first = await write({ title: 'Hair turns grey after a teleport' });
		const second = await write({ title: 'Hair turns grey after a teleport' });
		expect(await at()).toMatchObject({ count: 1, id: second, is: 'double' });
		expect(await countWaiting(db, { id: '', ...holder('community') })).toBe(0);

		const done = await keepApart(db, moderator, second, first, now);
		expect(done).toMatchObject({ what: 'separate', post: { id: second }, other: { id: first } });
		expect(await countWaiting(db, moderator)).toBe(0);
		await undoDecision(db, moderator, done?.id ?? 0, now);
		expect(await countWaiting(db, moderator)).toBe(1);
	});

	it('is said on the page of both posts too, until someone decides', async () => {
		const title = 'Hair turns grey after a teleport';
		const [first, second] = [await write({ title }), await write({ title })];
		const alone = await write({ title: 'Boats sink in the harbour' });
		// The AI can find a pair from its other side.
		await db.insert(lookAlike).values({ postId: first, otherId: second, shared: [], place: 0 });
		expect(await readDoubles(db, first)).toEqual([{ id: second, title }]);
		expect(await readDoubles(db, second)).toEqual([{ id: first, title }]);
		expect(await readDoubles(db, alone)).toEqual([]);

		const apart = await keepApart(db, moderator, first, second, now);
		expect(await readDoubles(db, first)).toEqual([]);
		expect(await readDoubles(db, second)).toEqual([]);
		await undoDecision(db, moderator, apart?.id ?? 0, now);
		expect(await readDoubles(db, second)).toHaveLength(1);

		await mergePosts(db, moderator, second, first, now);
		expect(await readDoubles(db, first)).toEqual([]);
	});

	it('says nothing of a post that waits', async () => {
		const first = await write({ title: 'Hair turns grey after a teleport' });
		await write({ title: 'Hair turns grey after a teleport', held: true });
		expect(await readDoubles(db, first)).toEqual([]);
	});

	it('asks about a post that waits only once it is published', async () => {
		await write({ title: 'Hair turns grey after a teleport' });
		const id = await write({ title: 'Hair turns grey after a teleport', held: true });
		expect(await at()).toMatchObject({ count: 1, id, is: 'new-account' });
		await decideHeld(db, moderator, id, 'publish', now);
		expect(await at()).toMatchObject({ count: 1, id, is: 'double' });
	});
});

describe('the pairs of an import', () => {
	const at = async (skipped: number[] = []) => {
		const { count, now: here, next } = await readQueue(db, moderator, skipped, now);
		return { count, id: here?.id, is: here?.item.is, next };
	};
	/** One from before the hub, whose text shares nothing with another. */
	const bring = async (title: string) => {
		const id = await write({ title });
		await db.update(post).set({ source: 'fider' }).where(eq(post.id, id));
		return id;
	};
	const pair = (postId: number, otherId: number, place = 4) =>
		db.insert(lookAlike).values({ postId, otherId, place, why: 'Both want it.' });

	it('come after what is new, those with the same title first', async () => {
		const [dark, night, boats, ships] = [
			await bring('Dark theme'),
			await bring('Night colours'),
			await bring('Boats sink'),
			await bring('Boats sink slowly')
		];
		await pair(night, dark);
		await pair(ships, boats);
		await db.delete(lookAlike).where(eq(lookAlike.place, 0));
		const spam = await write({ title: 'Cheap hats' });
		await db.insert(aiLook).values({ postId: spam, spam: 'It sells hats.' });
		expect(await at()).toMatchObject({ count: 3, id: spam, is: 'spam' });
		expect(await at([spam])).toMatchObject({ id: ships, is: 'double', next: 'Night colours' });
	});

	it('leave with a post that is merged, and come back with it', async () => {
		const [one, ...others] = [
			await bring('Anvil'),
			await bring('Bison'),
			await bring('Cedar'),
			await bring('Dune')
		];
		for (const id of others) await pair(id, one);
		await pair(others[1], others[0]);
		expect(await countWaiting(db, moderator)).toBe(3);

		const done = await mergePosts(db, moderator, one, others[0], now);
		// "Cedar" and "Bison" are left: nothing is asked about a post that is gone.
		expect(await at()).toEqual({ count: 1, id: others[1], is: 'double', next: undefined });
		expect(await readDoubles(db, others[2])).toEqual([]);
		await undoDecision(db, moderator, done?.id ?? 0, now);
		expect(await countWaiting(db, moderator)).toBe(3);
	});

	it('can be hundreds: each one shows once before the first comes back', async () => {
		const added = await db
			.insert(post)
			.values(
				Array.from({ length: 600 }, (_, turn) => ({
					kind: 'idea' as const,
					title: `Wish ${String(turn)}`,
					body: 'x',
					source: 'fider' as const
				}))
			)
			.returning({ id: post.id });
		const ids = added.map(({ id }) => id);
		await db
			.insert(lookAlike)
			.values(
				ids.slice(300).map((postId, turn) => ({ postId, otherId: ids[turn]!, place: 4, why: 'x' }))
			);
		// A real PostgreSQL counts its tables again by itself, about a minute later. Until then it reads
		// them in the way it chose when they were nearly empty, ten times slower.
		await db.execute(sql`analyze`);
		expect(await countWaiting(db, moderator)).toBe(300);
		const seen = new Set<number>();
		let skipped: number[] = [];
		for (let turn = 0; turn < 40; turn++) {
			const { id = 0 } = await at(skipped);
			seen.add(id);
			const address = new URL(moderationAddress({ skipped: [...skipped, id] }), 'https://x');
			skipped = readNumbers(address.searchParams.get('skipped') ?? '', MOST_SKIPPED);
		}
		expect(seen.size).toBe(40);
	});
});

describe('which of the two stays', () => {
	const stays = async (a: number, b: number) => (await readPair(db, a, b, moderator.id))?.stays.id;

	it('is the one with a status, then the most votes, then the oldest', async () => {
		const [a, b] = [await write(), await write()];
		expect(await stays(b, a)).toBe(a);
		await setVote(db, 'problems', b, (await newPerson()).id, true);
		expect(await stays(a, b)).toBe(b);
		await db.update(post).set({ status: 'working' }).where(eq(post.id, a));
		expect(await stays(a, b)).toBe(a);
	});

	it('needs two posts that everyone sees', async () => {
		const [a, held] = [await write(), await write({ held: true })];
		expect(await readPair(db, a, a, moderator.id)).toBeUndefined();
		expect(await readPair(db, a, held, moderator.id)).toBeUndefined();
		expect(await readPair(db, a, 999_999, moderator.id)).toBeUndefined();
	});
});

describe('a merge', () => {
	const votes = async (id: number) => (await read(id))?.votes;
	const talk = async (id: number) =>
		(
			await db
				.select({ body: comment.body })
				.from(comment)
				.where(eq(comment.postId, id))
				.orderBy(comment.createdAt)
		).map((row) => plainText(row.body));
	const merge = async (id: number, into: number, at = now) => {
		const done = await mergePosts(db, moderator, id, into, at);
		expect(done).toMatchObject({ what: 'merge', post: { id }, other: { id: into } });
		return done?.id ?? 0;
	};
	/** Everything there is, to compare before and after. */
	const everything = async () => ({
		posts: await db.select().from(post).orderBy(post.id),
		votes: await db
			.select({ at: vote.postId, by: vote.personId })
			.from(vote)
			.orderBy(vote.postId, vote.personId),
		follows: await db
			.select({ at: follow.postId, by: follow.personId, is: follow.wanted })
			.from(follow)
			.orderBy(follow.postId, follow.personId),
		comments: await db.select().from(comment).orderBy(comment.id)
	});

	it('brings the votes, the text, the pictures and the comments along', async () => {
		const host = await newPerson();
		const both = await newPerson();
		const only = await newPerson();
		const into = await write({ by: host });
		const id = await write({ title: 'Lag *here*', body: 'It **stops**.', pictures: [drawn] });
		await setVote(db, 'problems', into, both.id, true);
		await setVote(db, 'problems', id, both.id, true);
		await setVote(db, 'problems', id, only.id, true);
		await addComment(db, 'problems', id, only.id, 'Here too', []);
		await merge(id, into);

		expect(await votes(into)).toBe(4);
		expect(await talk(into)).toEqual(['Lag *here* It stops.', 'Here too']);
		const [said] = (await readComments(db, into, 50)).rows;
		expect(said?.pictures).toHaveLength(1);
		expect(await readPicture(db, said?.pictures[0]?.id ?? '', 'small')).toBeDefined();

		expect(await read(id)).toBeUndefined();
		expect(await read(id, moderator)).toBeUndefined();
		expect(await whereIsNow(db, id)).toEqual({ id: into, kind: 'problem' });
		expect(await whereIsNow(db, into)).toBeUndefined();
		expect(await readMerged(db, into, undefined, now)).toMatchObject([
			{ id, title: 'Lag *here*', undo: null }
		]);
		expect(await mergePosts(db, moderator, id, into, now)).toBeUndefined();
	});

	it('can be undone, and everything is as it was', async () => {
		const [voter, follower, quiet] = [await newPerson(), await newPerson(), await newPerson()];
		const into = await write({ by: await newPerson(), pictures: [drawn] });
		const id = await write({ pictures: [drawn, drawn] });
		await setVote(db, 'problems', id, voter.id, true);
		await setFollow(db, 'problems', id, follower.id, true);
		await setVote(db, 'problems', id, quiet.id, true);
		await setFollow(db, 'problems', id, quiet.id, false);
		await addComment(db, 'problems', id, voter.id, 'Here too', [drawn]);
		await addComment(db, 'problems', into, voter.id, 'There', []);
		const before = await everything();

		const done = await merge(id, into);
		expect(await everything()).not.toEqual(before);
		expect((await read(into, follower))?.followed).toBe(true);
		expect((await read(into, quiet))?.followed).toBe(false);

		expect(await undoDecision(db, moderator, done, now)).toMatchObject({ what: 'merge' });
		expect(await everything()).toEqual(before);
		expect((await read(id))?.pictures).toHaveLength(2);
		expect((await read(into))?.pictures).toHaveLength(1);
	});

	it('can be undone for 30 days, by whoever may merge', async () => {
		const [into, id] = [await write(), await write()];
		const done = await merge(id, into);
		const undo = async (role: Role, at: number) =>
			(await readMerged(db, into, holder(role), later(at)))[0]?.undo;
		expect(await undo('developer', UNMERGE_LASTS - 1)).toBe(done);
		expect(await undo('community', 0)).toBeNull();
		expect(await undo('developer', UNMERGE_LASTS)).toBeNull();
		const developer = await newPerson('developer');
		expect(await undoDecision(db, developer, done, later(UNMERGE_LASTS))).toBeUndefined();
		expect(await undoDecision(db, await newPerson('community'), done, now)).toBeUndefined();
		expect(await undoDecision(db, developer, done, later(UNMERGE_LASTS - 1))).toBeDefined();
	});

	it('keeps what was said and voted there since', async () => {
		const [into, id] = [await write({ by: await newPerson() }), await write()];
		const done = await merge(id, into);
		const late = await newPerson();
		await setVote(db, 'problems', into, late.id, true);
		await addComment(db, 'problems', into, late.id, 'After', []);
		await undoDecision(db, moderator, done, now);
		expect(await votes(into)).toBe(2);
		expect(await votes(id)).toBe(1);
		expect(await talk(into)).toEqual(['After']);
		expect(await talk(id)).toEqual([]);
	});

	it('of a post that already holds another one goes and comes back whole', async () => {
		const [a, b, c] = [
			await write({ title: 'A', by: await newPerson() }),
			await write({ title: 'B', by: await newPerson() }),
			await write({ title: 'C', by: await newPerson() })
		];
		const first = await merge(a, b);
		const second = await merge(b, c);
		expect(await votes(c)).toBe(3);
		expect(await whereIsNow(db, a)).toEqual({ id: c, kind: 'problem' });
		// The first one goes back once the second one did.
		expect(await readMerged(db, c, holder('founder'), now)).toMatchObject([
			{ id: b, undo: second },
			{ id: a, undo: null }
		]);
		expect(await undoDecision(db, moderator, first, now)).toBeUndefined();

		await undoDecision(db, moderator, second, now);
		expect(await votes(c)).toBe(1);
		expect(await votes(b)).toBe(2);
		expect(await talk(c)).toEqual([]);
		expect(await talk(b)).toEqual(['A x']);
		await undoDecision(db, moderator, first, now);
		expect(await votes(a)).toBe(1);
		expect(await talk(b)).toEqual([]);
	});

	it('keeps the vote of someone who voted for two posts that went there', async () => {
		const into = await write({ by: await newPerson() });
		const [a, b] = [await write(), await write()];
		const first = await merge(a, into);
		await merge(b, into);
		expect(await votes(into)).toBe(2);
		await undoDecision(db, moderator, first, now);
		expect(await votes(into)).toBe(2);
	});

	it('is told to its author and whoever followed it, not to the others', async () => {
		const host = await newPerson();
		const [voter, quiet] = [await newPerson(), await newPerson()];
		const into = await write({ by: host });
		const id = await write({ title: 'Grey hair' });
		await setVote(db, 'problems', id, voter.id, true);
		await setFollow(db, 'problems', id, author.id, true);
		await setVote(db, 'problems', id, quiet.id, true);
		await setFollow(db, 'problems', id, quiet.id, false);
		await moveTo(db, 'problems', into, moderator, { from: 'new', to: 'review' });
		const done = await merge(id, into, new Date(Date.now() + 1000));
		for (const one of [author, voter]) {
			// What happened there before they came is no news for them.
			expect(await readBell(db, one.id)).toMatchObject([
				{ id: into, news: [{ what: 'merged', title: 'Grey hair' }] }
			]);
		}
		expect(await readBell(db, quiet.id)).toEqual([]);
		expect(await readBell(db, host.id)).toMatchObject([
			{ news: [{ what: 'status', status: 'review' satisfies Status }] }
		]);
		await undoDecision(db, moderator, done, new Date(Date.now() + 2000));
		expect(await readBell(db, author.id)).toEqual([]);
	});

	it('closes the question about the two', async () => {
		const first = await write({ title: 'Hair turns grey after a teleport' });
		const second = await write({ title: 'Hair turns grey after a teleport' });
		expect(
			await db.$count(lookAlike, and(eq(lookAlike.postId, second), eq(lookAlike.otherId, first)))
		).toBe(1);
		expect(await countWaiting(db, moderator)).toBe(1);
		await merge(second, first);
		expect(await countWaiting(db, moderator)).toBe(0);
	});
});
