import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Blocking } from '../blocks.ts';
import { UNDO_LASTS } from '../progress.ts';
import type { Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import {
	blockAgain,
	blockWriter,
	countBlocks,
	readBlocks,
	readToBlock,
	unblock
} from './blocks.ts';
import { addComment } from './comments.ts';
import type { Database } from './db/index.ts';
import { block, comment, person } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { setCommentHidden, setPostHidden } from './hiding.ts';
import { readMembers } from './members.ts';
import { hideReported } from './moderation.ts';
import { addPost } from './posting.ts';
import { collectData, deleteAccount } from './profile.ts';
import { addReport } from './reports.ts';
import { readStop } from './settings.ts';
import { openSession, readSession, type Person } from './sign-in/sessions.ts';

let db: Database;
let turn = 0;
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const later = (more: number) => new Date(now.getTime() + more);
const rude: Blocking = { fault: 'rude', words: 'Calm down', days: 7 };

interface Someone {
	avatar: { key: string; username: string };
	token: string;
	who: Person;
}
/** Who they are at that time, as each page reads it. */
async function read(token: string, at = now): Promise<Person> {
	const found = await readSession(db, token, at);
	if (!found) throw new Error('Signed out');
	return found.person;
}
async function newPerson(role: Role = 'resident'): Promise<Someone> {
	const avatar = { key: randomUUID(), username: `block${String(++turn)}.test` };
	const token = await openSession(db, avatar, { role, now });
	return { avatar, token, who: await read(token) };
}
const write = (by: Someone, title = 'Slow doors') =>
	addPost(
		db,
		by.who.id,
		{ kind: 'problem', title, body: 'x', steps: '', viewer: '', why: '' },
		[],
		{ held: false }
	);
async function answer(by: Someone, postId: number) {
	await addComment(db, 'problems', postId, by.who.id, 'Nonsense!');
	const [last] = await db
		.select({ id: comment.id })
		.from(comment)
		.where(eq(comment.authorId, by.who.id));
	return last?.id ?? 0;
}

let author: Someone;
let moderator: Someone;
let post: number;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(block);
	author = await newPerson();
	moderator = await newPerson('moderator');
	post = await write(author);
});

describe('someone who is blocked', () => {
	it('stays signed in, and only reads until it ends', async () => {
		expect(author.who.blocked).toBeNull();
		const until = later(7 * DAY);
		expect(await blockWriter(db, moderator.who, { post }, rude, now)).toEqual({
			username: author.avatar.username,
			until
		});
		const them = await read(author.token);
		expect(them.blocked).toEqual({ until, fault: 'rude', words: 'Calm down' });
		expect(await readStop(db, them)).toBe('blocked');

		expect((await read(author.token, later(7 * DAY - 1))).blocked).not.toBeNull();
		const after = await read(author.token, until);
		expect(after.blocked).toBeNull();
		expect(await readStop(db, after)).toBeUndefined();
		expect(await countBlocks(db, until)).toBe(0);
	});

	it('waits for a moderator when it has no end', async () => {
		await blockWriter(db, moderator.who, { post }, { ...rude, days: 0 }, now);
		expect((await read(author.token, later(29 * DAY))).blocked).toMatchObject({ until: null });
		const [one] = await readBlocks(db, now);
		const { username } = author.avatar;
		expect(await unblock(db, moderator.who, one?.id ?? 0, now)).toEqual({ id: one?.id, username });
		expect((await read(author.token)).blocked).toBeNull();
		// The second moderator finds it done.
		expect(await unblock(db, moderator.who, one?.id ?? 0, now)).toBeUndefined();
	});

	it('does not count for the team, nor for anybody else', async () => {
		const other = await newPerson();
		await blockWriter(db, moderator.who, { post }, rude, now);
		expect((await read(other.token)).blocked).toBeNull();
		await db.update(person).set({ role: 'qa' }).where(eq(person.id, author.who.id));
		expect((await read(author.token)).blocked).toBeNull();
		expect(await readBlocks(db, now)).toEqual([]);
		expect(await countBlocks(db, now)).toBe(0);
		// Nobody unblocked them.
		await db.update(person).set({ role: 'tester' }).where(eq(person.id, author.who.id));
		expect((await read(author.token)).blocked).toMatchObject({ fault: 'rude' });
		expect(await countBlocks(db, now)).toBe(1);
	});
});

describe('who can be blocked', () => {
	it('is whoever wrote it, a comment as well as a post', async () => {
		const reader = await newPerson();
		const id = await answer(reader, post);
		expect(await readToBlock(db, moderator.who, { comment: id }, now)).toEqual({
			username: reader.avatar.username,
			photo: null,
			post: { id: post, kind: 'problem', title: 'Slow doors' },
			commentId: id,
			already: false
		});
		await blockWriter(db, moderator.who, { comment: id }, rude, now);
		expect((await read(reader.token)).blocked).not.toBeNull();
		expect((await read(author.token)).blocked).toBeNull();
	});

	it('is never the team, oneself, nor someone who left', async () => {
		const colleague = await newPerson('developer');
		const founder = await newPerson('founder');
		const theirs = await write(colleague);
		const mine = await write(moderator);
		for (const by of [moderator, founder]) {
			expect(await blockWriter(db, by.who, { post: theirs }, rude, now)).toBe('gone');
		}
		expect(await blockWriter(db, moderator.who, { post: mine }, rude, now)).toBe('gone');
		expect(await blockWriter(db, moderator.who, { post: 999_999 }, rude, now)).toBe('gone');
		await answer(await newPerson(), post);
		await deleteAccount(db, author.who.id);
		expect(await readToBlock(db, moderator.who, { post }, now)).toBeUndefined();
		expect(await db.$count(block)).toBe(0);
	});

	it('is chosen by who moderates only', async () => {
		for (const role of ['resident', 'tester', 'qa'] as const) {
			const by = await newPerson(role);
			expect(await blockWriter(db, by.who, { post }, rude, now)).toBe('gone');
		}
		expect((await read(author.token)).blocked).toBeNull();
	});

	it('is blocked once', async () => {
		const second = await newPerson('moderator');
		await blockWriter(db, moderator.who, { post }, rude, now);
		expect(await readToBlock(db, second.who, { post }, now)).toMatchObject({ already: true });
		const longer = { ...rude, days: 30 as const };
		expect(await blockWriter(db, second.who, { post }, longer, now)).toBe('already');
		// Once it is over, they can be blocked again.
		const after = later(8 * DAY);
		expect(await blockWriter(db, second.who, { post }, longer, after)).toMatchObject({
			until: later(38 * DAY)
		});
		expect(await countBlocks(db, after)).toBe(1);
	});

	it('is offered in the queue beside what was just hidden', async () => {
		const reader = await newPerson();
		const hide = async (commentId?: number) => {
			const about = { postId: post, commentId };
			const { who } = await newPerson();
			await addReport(db, who, 'problems', about, { fault: 'rude', words: undefined }, now);
			const made = await hideReported(db, moderator.who, about, now);
			return made === 'edited' ? undefined : made;
		};
		const id = await answer(reader, post);
		expect((await hide(id))?.writer).toEqual({
			username: reader.avatar.username,
			commentId: id
		});
		expect((await hide())?.writer).toEqual({
			username: author.avatar.username,
			commentId: null
		});
	});
});

describe('Undo', () => {
	const block1 = async () => {
		await blockWriter(db, moderator.who, { post }, rude, now);
		return (await readBlocks(db, now))[0]?.id ?? 0;
	};

	it('blocks them again as before, for whoever unblocked them', async () => {
		const id = await block1();
		const second = await newPerson('moderator');
		await unblock(db, moderator.who, id, now);
		expect(await blockAgain(db, second.who, id, now)).toBeUndefined();
		const { username } = author.avatar;
		expect(await blockAgain(db, moderator.who, id, later(1000))).toEqual({ username });
		expect((await read(author.token)).blocked).toEqual({
			until: later(7 * DAY),
			fault: 'rude',
			words: 'Calm down'
		});
		// It never happened, for the log either.
		const deeds = (await readActivity(db, 50)).rows.map(({ deed }) => deed.is);
		expect(deeds).toContain('blocked');
		expect(deeds).not.toContain('unblocked');
	});

	it('works for an hour, and not over another one', async () => {
		const id = await block1();
		await unblock(db, moderator.who, id, now);
		expect(await blockAgain(db, moderator.who, id, later(UNDO_LASTS))).toBeUndefined();
		await blockWriter(db, moderator.who, { post }, rude, now);
		expect(await blockAgain(db, moderator.who, id, now)).toBeUndefined();
		expect(await countBlocks(db, now)).toBe(1);
	});
});

describe('a deleted account', () => {
	it('is blocked when the same avatar comes back', async () => {
		await answer(await newPerson(), post);
		await blockWriter(db, moderator.who, { post }, rude, now);
		await deleteAccount(db, author.who.id, now);
		expect(await readBlocks(db, now)).toMatchObject([{ username: null, fault: 'rude' }]);

		// Someone else signs in: it is not for them.
		expect((await newPerson()).who.blocked).toBeNull();
		const back = await read(await openSession(db, author.avatar, { now }));
		expect(back.id).not.toBe(author.who.id);
		expect(back.blocked).toEqual({ until: later(7 * DAY), fault: 'rude', words: 'Calm down' });
	});

	it('is free once a moderator said so', async () => {
		await blockWriter(db, moderator.who, { post }, { ...rude, days: 0 }, now);
		await deleteAccount(db, author.who.id, now);
		const [one] = await readBlocks(db, now);
		expect(await unblock(db, moderator.who, one?.id ?? 0, now)).toEqual({
			id: one?.id,
			username: null
		});
		const token = await openSession(db, author.avatar, { now });
		expect((await read(token)).blocked).toBeNull();
		// They came back, and the moderator still has the Undo of that hour.
		await blockAgain(db, moderator.who, one?.id ?? 0, later(UNDO_LASTS - 1));
		expect((await read(token)).blocked).toMatchObject({ fault: 'rude' });
	});

	it('leaves nothing of one that was over', async () => {
		await blockWriter(db, moderator.who, { post }, rude, now);
		const after = later(8 * DAY);
		await deleteAccount(db, author.who.id, after);
		expect(await db.$count(block)).toBe(0);
	});

	it('leaves nothing once it ends', async () => {
		await blockWriter(db, moderator.who, { post }, rude, now);
		await deleteAccount(db, author.who.id, now);
		expect(await db.$count(block)).toBe(1);
		await openSession(db, moderator.avatar, { now: later(8 * DAY) });
		expect(await db.$count(block)).toBe(0);
	});
});

it('is forgotten a year after it ends', async () => {
	await blockWriter(db, moderator.who, { post }, rude, now);
	await openSession(db, moderator.avatar, { now: later((7 + 364) * DAY) });
	expect(await db.$count(block)).toBe(1);
	await openSession(db, moderator.avatar, { now: later((7 + 366) * DAY) });
	expect(await db.$count(block)).toBe(0);

	// Without an end, it stays.
	await blockWriter(db, moderator.who, { post }, { ...rude, days: 0 }, now);
	await openSession(db, moderator.avatar, { now: later(500 * DAY) });
	expect(await db.$count(block)).toBe(1);
});

it('is in the log, on the page of the members and in their data', async () => {
	const { username } = author.avatar;
	await blockWriter(db, moderator.who, { post }, { ...rude, days: 0 }, now);
	const search = { text: username, role: undefined, rows: 20 };
	expect((await readMembers(db, search, now)).members).toMatchObject([
		{ blocked: { until: null } }
	]);
	await db.delete(block);

	await blockWriter(db, moderator.who, { post }, rude, now);
	const [one] = await readBlocks(db, now);
	expect(one).toMatchObject({
		username,
		by: moderator.avatar.username,
		post: { id: post, title: 'Slow doors' },
		commentId: null
	});
	await unblock(db, moderator.who, one?.id ?? 0, later(1000));
	const { rows } = await readActivity(db, 50);
	const done = rows.filter(({ deed }) => 'username' in deed && deed.username === username);
	expect(done).toMatchObject([
		{ who: moderator.avatar.username, deed: { is: 'unblocked' } },
		{ who: moderator.avatar.username, deed: { is: 'blocked', until: later(7 * DAY) } }
	]);

	expect((await readMembers(db, search, now)).members).toMatchObject([{ blocked: null }]);
	await blockWriter(db, moderator.who, { post }, rude, now);
	expect((await readMembers(db, search, now)).members).toMatchObject([
		{ blocked: { until: later(7 * DAY) } }
	]);

	const data = await collectData(db, author.who.id, 'https://hub.test');
	expect(data?.blocked).toMatchObject([
		{ fault: 'rude', words: 'Calm down', endedByTheTeamOn: later(1000) },
		{ fault: 'rude', endedByTheTeamOn: null }
	]);
	// Who did it is for the team.
	expect(JSON.stringify(data)).not.toContain(moderator.avatar.username);
});

it('stays when what it is about is shown again', async () => {
	const reader = await newPerson();
	const id = await answer(reader, post);
	await setCommentHidden(db, moderator.who, post, id, true);
	await blockWriter(db, moderator.who, { comment: id }, rude, now);
	await setCommentHidden(db, moderator.who, post, id, false);
	await setPostHidden(db, moderator.who, 'problems', post, true);
	expect((await read(reader.token)).blocked).not.toBeNull();
});
