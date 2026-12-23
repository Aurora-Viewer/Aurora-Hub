import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LONGEST_COMMENT } from '../board.ts';
import { readBoard, readPost } from './board.ts';
import {
	addComment,
	editComment,
	eraseRemovedComments,
	putCommentBack,
	readComment,
	readComments,
	REMOVED_LASTS,
	removeComment,
	setHelped
} from './comments.ts';
import type { Database } from './db/index.ts';
import { comment, person, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { readWritten } from '../writing/written.ts';

let db: Database;
let nova: string;
let juniper: string;
let team: string;
/** A problem of its own for each test. */
let postId: number;

beforeAll(async () => {
	db = await openForTests();
	const people = await db
		.insert(person)
		.values([
			{ username: 'nova.test' },
			{ username: 'juniper.test' },
			{ username: 'team.test', role: 'moderator' }
		])
		.returning({ id: person.id });
	[nova = '', juniper = '', team = ''] = people.map((one) => one.id);
}, 60_000);

beforeEach(async () => {
	const [made] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Commented on', body: 'x' })
		.returning({ id: post.id });
	postId = made?.id ?? 0;
});

const say = (authorId: string, body: string) => addComment(db, 'problems', postId, authorId, body);
const read = (viewer?: string, now?: Date) => readComments(db, postId, 100, viewer, false, now);
const seenBy = async (viewer?: string, now?: Date) => (await read(viewer, now)).rows;
const only = async (viewer?: string) => (await seenBy(viewer))[0]?.id ?? 0;

describe('what someone typed', () => {
	it.each(['', '  \n\t ', '\0\x07', '\u200b\u2060 \ufeff'])(
		'is empty when nobody can read it (%j)',
		(text) => {
			expect(readComment(text)).toEqual({ why: 'empty' });
		}
	);

	it('is kept as it is, without the spaces around', () => {
		expect(readComment('\n Same <b>here</b>\r\n\r\n👩‍🚀 ')).toEqual({
			body: 'Same <b>here</b>\n\n👩‍🚀'
		});
	});

	it('has a limit', () => {
		expect(readComment('x'.repeat(LONGEST_COMMENT))).toHaveProperty('body');
		expect(readComment('x'.repeat(LONGEST_COMMENT + 1))).toEqual({ why: 'long' });
	});
});

describe('the comments of a post', () => {
	it('are read in the order they were written, and say who is of the team', async () => {
		await say(nova, 'one');
		await say(team, 'two');
		await say(juniper, 'three');
		expect(await seenBy(nova)).toMatchObject([
			{
				written: readWritten('one'),
				author: 'nova.test',
				fromTeam: false,
				mine: true,
				edited: false
			},
			{ written: readWritten('two'), author: 'team.test', fromTeam: true, mine: false },
			{ written: readWritten('three'), author: 'juniper.test', fromTeam: false, mine: false }
		]);
		expect((await seenBy()).map((one) => one.mine)).toEqual([false, false, false]);
	});

	it('start with the newest when there are many', async () => {
		for (const body of ['one', 'two', 'three']) await say(nova, body);
		const two = await readComments(db, postId, 2);
		expect(two.rows.map((one) => one.written)).toEqual([readWritten('two'), readWritten('three')]);
		expect(two.older).toBe(true);
		expect((await readComments(db, postId, 3)).older).toBe(false);
	});

	it('stay when their author’s account is deleted', async () => {
		const [gone] = await db
			.insert(person)
			.values({ username: 'gone.test' })
			.returning({ id: person.id });
		await say(gone?.id ?? '', 'still here');
		await db.delete(person).where(eq(person.username, 'gone.test'));
		expect(await seenBy(nova)).toMatchObject([
			{ written: readWritten('still here'), author: null, fromTeam: false, mine: false }
		]);
	});

	it('need a post, in its own list', async () => {
		expect(await addComment(db, 'ideas', postId, nova, 'x')).toBe(false);
		expect(await addComment(db, 'problems', 999_999_999, nova, 'x')).toBe(false);
		expect(await seenBy()).toEqual([]);
	});
});

describe('changing a comment', () => {
	it('shows it, and only when the words changed', async () => {
		await say(nova, 'before');
		const id = await only();
		expect(await editComment(db, postId, id, nova, 'before')).toBe(true);
		expect(await seenBy()).toMatchObject([{ written: readWritten('before'), edited: false }]);
		expect(await editComment(db, postId, id, nova, 'after')).toBe(true);
		expect(await seenBy()).toMatchObject([{ written: readWritten('after'), edited: true }]);
	});

	it('is for its author only, the team included', async () => {
		await say(nova, 'mine');
		const id = await only();
		for (const other of [juniper, team]) {
			expect(await editComment(db, postId, id, other, 'theirs')).toBe(false);
			expect(await removeComment(db, postId, id, other)).toBe(false);
		}
		expect(await editComment(db, postId + 1, id, nova, 'elsewhere')).toBe(false);
		await removeComment(db, postId, id, nova);
		expect(await putCommentBack(db, postId, id, juniper)).toBe(false);
		expect(await putCommentBack(db, postId, id, nova)).toBe(true);
		expect(await seenBy()).toMatchObject([{ written: readWritten('mine') }]);
	});
});

describe('removing a comment', () => {
	const now = new Date('2026-06-15T12:00:00Z');
	const after = (time: number) => new Date(now.getTime() + time);

	it('hides it at once, and leaves its author the way back', async () => {
		await say(nova, 'oops');
		const id = await only();
		expect(await removeComment(db, postId, id, nova)).toBe(true);
		expect(await seenBy()).toEqual([]);
		expect(await seenBy(juniper)).toEqual([]);
		expect(await seenBy(nova)).toMatchObject([{ id, removed: true, written: [], typed: '' }]);
		expect(await editComment(db, postId, id, nova, 'still?')).toBe(false);
		expect(await readPost(db, 'problems', postId)).toMatchObject({ comments: 0 });
		const search = { text: 'Commented on', sort: 'new', rows: 1 } as const;
		expect((await readBoard(db, 'problems', search)).posts).toMatchObject([{ comments: 0 }]);

		expect(await putCommentBack(db, postId, id, nova)).toBe(true);
		expect(await seenBy()).toMatchObject([{ written: readWritten('oops'), removed: false }]);
	});

	it('erases it after an hour', async () => {
		await say(nova, 'gone for good');
		const id = await only();
		await removeComment(db, postId, id, nova, now);
		expect(await seenBy(nova, after(REMOVED_LASTS - 1))).toHaveLength(1);
		expect(await seenBy(nova, after(REMOVED_LASTS))).toEqual([]);
		expect(await putCommentBack(db, postId, id, nova, after(REMOVED_LASTS))).toBe(false);

		await eraseRemovedComments(db, after(REMOVED_LASTS));
		expect(await db.$count(comment, eq(comment.id, id))).toBe(0);
	});
});

describe('a question from the team', () => {
	const ask = (body: string) =>
		addComment(db, 'problems', postId, team, body, [], { question: true });
	const answer = (authorId: string, body: string, answerTo: number | undefined) =>
		addComment(db, 'problems', postId, authorId, body, [], { answerTo });
	const words = (rows: { typed: string; written: unknown }[] | undefined) =>
		rows?.map((one) => one.written);

	it('comes first, with its answers, until one of them helps', async () => {
		await say(juniper, 'before');
		await ask('How many?');
		await say(juniper, 'after');
		const asked = await read(nova);
		expect(asked.pinned).toMatchObject({ written: readWritten('How many?'), answers: [] });
		expect(words(asked.rows)).toEqual([readWritten('before'), readWritten('after')]);

		await answer(nova, 'Twelve', asked.pinned?.id);
		await answer(juniper, 'Two', asked.pinned?.id);
		const answered = await read(nova);
		expect(words(answered.pinned?.answers)).toEqual([readWritten('Twelve'), readWritten('Two')]);
		expect(answered.rows).toHaveLength(2);

		const twelve = answered.pinned?.answers?.[0]?.id ?? 0;
		expect(await setHelped(db, postId, twelve, team, true)).toBe(true);
		const helped = await read();
		expect(helped.pinned).toBeUndefined();
		// It goes back to its place, with its answers.
		expect(words(helped.rows)).toEqual([
			readWritten('before'),
			readWritten('How many?'),
			readWritten('after')
		]);
		expect(helped.rows[1]?.answers).toMatchObject([{ helped: true }, { helped: false }]);

		await setHelped(db, postId, twelve, team, false);
		expect((await read()).pinned).toBeDefined();
	});

	it('gives its place to the next one', async () => {
		await ask('One?');
		await ask('Two?');
		const { pinned, rows } = await read();
		expect(pinned).toMatchObject({ written: readWritten('Two?') });
		expect(words(rows)).toEqual([readWritten('One?')]);
	});

	it('leaves its answers behind when it goes', async () => {
		await ask('Really?');
		const id = (await read()).pinned?.id ?? 0;
		await answer(nova, 'Yes', id);
		await removeComment(db, postId, id, team);
		const { pinned, rows } = await read(nova);
		expect(pinned).toBeUndefined();
		expect(words(rows)).toEqual([readWritten('Yes')]);
		await putCommentBack(db, postId, id, team);
		expect((await read()).pinned?.answers).toHaveLength(1);
	});

	it('is of its own post, and an answer to nothing is a comment', async () => {
		await say(nova, 'not a question');
		const id = await only();
		await answer(juniper, 'So?', id);
		await answer(juniper, 'Where?', 999_999_999);
		expect(await seenBy()).toHaveLength(3);
	});

	it('is not answered by a comment, nor by whoever says that it helps', async () => {
		await say(nova, 'a comment');
		expect(await setHelped(db, postId, await only(), team, true)).toBe(false);
		await ask('And?');
		await answer(team, 'We found out', (await read()).pinned?.id);
		const own = (await read()).pinned?.answers?.[0]?.id ?? 0;
		expect(await setHelped(db, postId, own, team, true)).toBe(false);
		expect(await setHelped(db, postId, own, juniper, true)).toBe(true);
	});
});
