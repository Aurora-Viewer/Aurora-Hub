import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Decided } from '../moderation.ts';
import type { Fault } from '../reports.ts';
import { rightsOf, type Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import { readPost } from './board.ts';
import { addComment, editComment, readComments, removeComment } from './comments.ts';
import type { Database } from './db/index.ts';
import { comment, person, picture, post, report } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { setCommentHidden, setPostHidden } from './hiding.ts';
import {
	hideReported,
	keepReported,
	markReported,
	mergePosts,
	readQueue,
	undoDecision
} from './moderation.ts';
import { addPost, correctPost } from './posting.ts';
import { collectData, deleteAccount } from './profile.ts';
import { addReport, readMyReports, type ReportedThing } from './reports.ts';

let db: Database;
let turn = 0;
const HOUR = 60 * 60 * 1000;
const now = new Date();
const later = (more: number) => new Date(now.getTime() + more);

interface Someone {
	id: string;
	role: Role;
	rights: ReturnType<typeof rightsOf>;
}
async function newPerson(role: Role = 'resident'): Promise<Someone> {
	const [one] = await db
		.insert(person)
		.values({ username: `report${String(++turn)}.test`, role })
		.returning({ id: person.id });
	return { id: one?.id ?? '', role, rights: rightsOf(role) };
}

const file = new Uint8Array([1, 2, 3]);
const drawn = { adult: false, width: 2, height: 1, large: file, small: file, blurred: file };
const write = (by: Someone, title = 'Slow doors', pictures: (typeof drawn)[] = []) =>
	addPost(
		db,
		by.id,
		{ kind: 'problem', title, body: 'x', steps: '', viewer: '', why: '' },
		pictures,
		{ held: false }
	);
async function answer(
	by: Someone,
	postId: number,
	body = 'Nonsense!',
	pictures: (typeof drawn)[] = []
) {
	await addComment(db, 'problems', postId, by.id, body, pictures);
	const [last] = await db
		.select({ id: comment.id })
		.from(comment)
		.where(eq(comment.authorId, by.id));
	return last?.id ?? 0;
}

let author: Someone;
let reader: Someone;
let moderator: Someone;
let id: number;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(post);
	[author, reader, moderator] = await Promise.all([
		newPerson(),
		newPerson(),
		newPerson('moderator')
	]);
	id = await write(author);
});

const tell = (by: Someone, about: ReportedThing, fault: Fault = 'rude', at = now, words?: string) =>
	addReport(db, by, 'problems', about, { fault, words }, at);
/** The decision to undo. */
const idOf = (made: Decided | 'edited' | undefined) => (made === 'edited' ? 0 : (made?.id ?? 0));
/** What the queue asks this person first, and how much waits. */
async function asks(who = moderator) {
	const { now: one, count } = await readQueue(db, who);
	const item = one?.item;
	return {
		count,
		id: one?.id,
		comment: item?.is === 'reported' ? item.comment?.id : undefined,
		faults: item?.is === 'reported' ? item.reports.map(({ fault }) => fault) : undefined
	};
}
const mine = async (who = reader, commentIds: number[] = []) =>
	Object.fromEntries(await readMyReports(db, who.id, id, commentIds));
const nothing = { count: 0, id: undefined, comment: undefined, faults: undefined };

describe('telling the moderators', () => {
	it('is once for each person: what they said first stays', async () => {
		expect(await tell(reader, { postId: id }, 'spam', now, 'Buy doors')).toBe('done');
		expect(await tell(reader, { postId: id }, 'rude')).toBe('done');
		expect(await tell(await newPerson(), { postId: id }, 'other', later(1), 'Hm')).toBe('done');
		expect(await asks()).toMatchObject({ count: 1, id, faults: ['spam', 'other'] });
		expect(await mine()).toEqual({ post: 'waits' });
		expect(await mine(author)).toEqual({});
		expect(await readMyReports(db, undefined, id, [])).toEqual(new Map());
	});

	it('is about what everyone sees, on its own list', async () => {
		const said = await answer(author, id);
		const other = await write(author);
		expect(await tell(reader, { postId: other, commentId: said })).toBe('gone');
		expect(
			await addReport(db, reader, 'ideas', { postId: id }, { fault: 'spam', words: undefined })
		).toBe('gone');
		expect(await tell(reader, { postId: 999_999 })).toBe('gone');
		await setCommentHidden(db, moderator, id, said, true);
		expect(await tell(reader, { postId: id, commentId: said })).toBe('gone');
		await setPostHidden(db, moderator, 'problems', id, true);
		expect(await tell(reader, { postId: id })).toBe('gone');
	});

	it('is not about one’s own, nor for who can hide it', async () => {
		expect(await tell(author, { postId: id })).toBe('not-theirs');
		expect(await tell(moderator, { postId: id })).toBe('not-theirs');
		expect(await asks()).toEqual(nothing);
	});

	it('comes before everything else, the oldest first', async () => {
		const second = await write(author, 'Loud windows');
		await tell(reader, { postId: second });
		await tell(reader, { postId: id }, 'rude', later(5));
		expect(await asks()).toMatchObject({ count: 2, id: second });
	});
});

describe('who is asked', () => {
	it('is whoever may hide it', async () => {
		const ofTeam = await newPerson('moderator');
		const fromTeam = await write(ofTeam, 'From the team');
		await tell(reader, { postId: fromTeam });
		expect(await asks()).toEqual(nothing);
		expect(await asks(ofTeam)).toEqual(nothing);
		expect(await asks(await newPerson('founder'))).toMatchObject({ count: 1, id: fromTeam });
		expect(await asks(await newPerson('developer'))).toEqual(nothing);
	});

	it('is nobody once it is gone', async () => {
		const said = await answer(author, id);
		await tell(reader, { postId: id, commentId: said });
		expect(await asks()).toMatchObject({ id, comment: said });
		await removeComment(db, id, said, author.id);
		expect(await asks()).toEqual(nothing);
	});
});

describe('the answer', () => {
	it('is that it stays: whoever reports it later asks again', async () => {
		await tell(reader, { postId: id });
		const made = await keepReported(db, moderator, { postId: id }, now);
		expect(made).toMatchObject({ what: 'keep', post: { id } });
		expect(await asks()).toEqual(nothing);
		expect(await mine()).toEqual({ post: 'kept' });
		// Nobody can answer twice.
		expect(await keepReported(db, moderator, { postId: id }, now)).toBeUndefined();
		expect(await hideReported(db, moderator, { postId: id }, now)).toBeUndefined();
		// The same person again says nothing new.
		await tell(reader, { postId: id }, 'spam', later(HOUR));
		expect(await asks()).toEqual(nothing);
		await tell(await newPerson(), { postId: id }, 'spam', later(HOUR));
		expect(await asks()).toMatchObject({ id, faults: ['spam'] });
	});

	it('is that the post goes, and Undo asks again', async () => {
		await tell(reader, { postId: id });
		const made = await hideReported(db, moderator, { postId: id }, now);
		expect(made).toMatchObject({ what: 'hide', post: { id } });
		expect((await readPost(db, 'problems', id, reader.id, false))?.hidden).not.toBeNull();
		expect(await asks()).toEqual(nothing);
		await undoDecision(db, moderator, idOf(made), later(1000));
		expect((await readPost(db, 'problems', id, reader.id, false))?.hidden).toBeNull();
		expect(await asks()).toMatchObject({ id, faults: ['rude'] });
		expect(await mine()).toEqual({ post: 'waits' });
	});

	it('is that the comment goes, and Undo asks again', async () => {
		const said = await answer(author, id);
		const about = { postId: id, commentId: said };
		await tell(reader, about);
		const made = await hideReported(db, moderator, about, now);
		expect(made).toMatchObject({ what: 'hide-comment', post: { id } });
		const read = async () => (await readComments(db, id, 10, reader.id, false)).rows;
		expect(await read()).toEqual([]);
		expect(await undoDecision(db, moderator, idOf(made), later(1000))).toBeDefined();
		expect(await read()).toMatchObject([{ id: said, reported: 'waits' }]);
		expect(await undoDecision(db, moderator, idOf(made), later(1000))).toBeUndefined();
		expect(await asks()).toMatchObject({ comment: said });
	});

	it('does not undo what was decided on the page since', async () => {
		const said = await answer(author, id);
		const about = { postId: id, commentId: said };
		await tell(reader, about);
		const made = await hideReported(db, moderator, about, now);
		const another = await newPerson('moderator');
		await setCommentHidden(db, another, id, said, false, later(1));
		await setCommentHidden(db, another, id, said, true, later(2));
		expect(await undoDecision(db, moderator, idOf(made), later(1000))).toBeUndefined();
		expect((await readComments(db, id, 10, reader.id, false)).rows).toEqual([]);
	});

	it('is given from the page too', async () => {
		const said = await answer(author, id);
		await tell(reader, { postId: id });
		await tell(reader, { postId: id, commentId: said }, 'spam', later(1));
		expect(await asks()).toMatchObject({ count: 1, comment: undefined });
		await setCommentHidden(db, moderator, id, said, true, now);
		await setPostHidden(db, moderator, 'problems', id, true, now);
		expect(await asks()).toEqual(nothing);
		// Shown again much later: the team said that it can stay.
		await setPostHidden(db, moderator, 'problems', id, false, later(3 * HOUR));
		expect(await asks()).toEqual(nothing);
	});

	it('is that its pictures are for adults, all at once', async () => {
		const shown = await write(author, 'Two pictures', [drawn, drawn, { ...drawn, adult: true }]);
		await tell(reader, { postId: shown }, 'adult');
		const adults = () => db.$count(picture, eq(picture.adult, true));
		const made = await markReported(db, moderator, { postId: shown }, now);
		expect(made).toMatchObject({ what: 'adult', post: { id: shown } });
		expect(await adults()).toBe(3);
		expect(await asks()).toEqual(nothing);
		await undoDecision(db, moderator, idOf(made), later(1000));
		expect(await adults()).toBe(1);
		expect(await asks()).toMatchObject({ id: shown, faults: ['adult'] });
	});

	it('has nothing to mark without a picture', async () => {
		await tell(reader, { postId: id }, 'adult');
		expect(await markReported(db, moderator, { postId: id }, now)).toBeUndefined();
		expect(await asks()).toMatchObject({ id });
	});

	it('is in the log', async () => {
		const said = await answer(author, id);
		await tell(reader, { postId: id });
		await tell(reader, { postId: id, commentId: said }, 'rude', later(1));
		await keepReported(db, moderator, { postId: id }, now);
		await keepReported(db, moderator, { postId: id, commentId: said }, later(1));
		const deeds = (await readActivity(db, 10)).rows.map(({ deed }) => deed.is);
		expect(deeds.slice(0, 2)).toEqual(['keep-comment', 'keep']);
	});
});

describe('when the text changes', () => {
	const change = (body: string, at: Date, viewer = '') =>
		correctPost(
			db,
			'problems',
			id,
			author.id,
			{ title: 'Slow doors', body, steps: '', viewer, why: '' },
			{ kept: [], added: [] },
			at
		);

	it('lets the same person report a post again, and only then asks again', async () => {
		await tell(reader, { postId: id }, 'spam', now, 'Buy doors');
		await keepReported(db, moderator, { postId: id }, later(1));
		await change('Fools!', later(2));
		expect(await asks()).toEqual(nothing);
		expect(await mine()).toEqual({});
		await tell(reader, { postId: id }, 'rude', later(3));
		expect(await asks()).toMatchObject({ count: 1, id, faults: ['rude'] });
		expect(await mine()).toEqual({ post: 'waits' });
		expect((await collectData(db, reader.id, 'https://hub.example'))?.reports).toMatchObject([
			{ fault: 'rude', words: null }
		]);
		// The new text is answered like the first one.
		await keepReported(db, moderator, { postId: id }, later(4));
		expect(await mine()).toEqual({ post: 'kept' });
		await tell(reader, { postId: id }, 'spam', later(5));
		expect(await asks()).toEqual(nothing);
	});

	it('lets the same person report a comment again', async () => {
		const said = await answer(author, id);
		const about = { postId: id, commentId: said };
		await tell(reader, about);
		await keepReported(db, moderator, about, later(1));
		await editComment(db, id, said, author.id, 'Nonsense!', undefined, later(2));
		expect(await mine(reader, [said])).toEqual({ [said]: 'kept' });
		await editComment(db, id, said, author.id, 'Fools!', undefined, later(3));
		expect(await mine(reader, [said])).toEqual({});
		expect(await asks()).toEqual(nothing);
		await tell(reader, about, 'rude', later(4));
		expect(await asks()).toMatchObject({ comment: said, faults: ['rude'] });
	});

	it('keeps a report that waits, and what they said first', async () => {
		await tell(reader, { postId: id }, 'spam');
		await change('Cleaner.', later(1));
		await tell(reader, { postId: id }, 'rude', later(2));
		expect(await asks()).toMatchObject({ faults: ['spam'] });
		expect(await mine()).toEqual({ post: 'waits' });
	});

	it('is not when only the version of the viewer does', async () => {
		await tell(reader, { postId: id });
		await keepReported(db, moderator, { postId: id }, later(1));
		await change('x', later(2), 'Aurora Viewer 0.9.16');
		expect(await mine()).toEqual({ post: 'kept' });
	});

	it('leaves Undo as it is: the first report waits again, until it is answered', async () => {
		await tell(reader, { postId: id }, 'spam');
		const made = await keepReported(db, moderator, { postId: id }, later(1));
		await change('Other words.', later(2));
		await undoDecision(db, moderator, idOf(made), later(3));
		expect(await asks()).toMatchObject({ id, faults: ['spam'] });
		expect(await mine()).toEqual({ post: 'waits' });
		await keepReported(db, moderator, { postId: id }, later(4));
		expect(await mine()).toEqual({ post: 'kept' });
	});

	it('refuses an answer about the text of before', async () => {
		const said = await answer(author, id, 'Nonsense!', [drawn]);
		const about = { postId: id, commentId: said };
		const shows = async () => {
			const item = (await readQueue(db, moderator)).now?.item;
			return item?.is === 'reported' ? item : undefined;
		};
		await tell(reader, { postId: id });
		const post = await shows();
		expect(post).toMatchObject({ post: { edited: false } });
		await change('Fools!', later(1));
		for (const decide of [keepReported, hideReported, markReported]) {
			const seen = { postId: id, version: post?.version };
			expect(await decide(db, moderator, seen, later(2))).toBe('edited');
		}
		expect(await asks()).toMatchObject({ id, faults: ['rude'] });
		expect(await shows()).toMatchObject({ post: { edited: true } });
		const latest = { postId: id, version: (await shows())?.version };
		expect(await keepReported(db, moderator, latest, later(3))).toMatchObject({ what: 'keep' });

		await tell(reader, about);
		const comment = await shows();
		expect(comment).toMatchObject({ comment: { id: said, edited: false } });
		await editComment(db, id, said, author.id, 'Fools!', undefined, later(4));
		for (const decide of [keepReported, hideReported, markReported]) {
			const seen = { ...about, version: comment?.version };
			expect(await decide(db, moderator, seen, later(5))).toBe('edited');
		}
		expect(await shows()).toMatchObject({ comment: { edited: true } });
		const now = { ...about, version: (await shows())?.version };
		expect(await hideReported(db, moderator, now, later(6))).toMatchObject({
			what: 'hide-comment'
		});
	});
});

describe('a report', () => {
	it('goes along when the post becomes a part of another, and comes back', async () => {
		const stays = await write(author, 'Doors are slow');
		await tell(reader, { postId: id });
		const made = await mergePosts(db, moderator, id, stays, now);
		const [text] = await db
			.select({ id: comment.id })
			.from(comment)
			.where(eq(comment.postId, stays));
		expect(await asks()).toMatchObject({ id: stays, comment: text?.id });
		await undoDecision(db, moderator, idOf(made), later(1000));
		expect(await asks()).toMatchObject({ id, comment: undefined, faults: ['rude'] });
	});

	it('is in the data of whoever sent it, and goes with their account', async () => {
		const said = await answer(author, id);
		await tell(reader, { postId: id }, 'spam', now, 'Buy doors');
		await tell(reader, { postId: id, commentId: said });
		const data = await collectData(db, reader.id, 'https://hub.example');
		expect(data?.reports).toMatchObject([
			{ what: 'the post', fault: 'spam', words: 'Buy doors' },
			{ what: 'a comment', fault: 'rude', words: null }
		]);
		expect((await collectData(db, author.id, 'https://hub.example'))?.reports).toEqual([]);
		await deleteAccount(db, reader.id);
		expect(await db.$count(report)).toBe(0);
		expect(await asks()).toEqual(nothing);
	});
});
