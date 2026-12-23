import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UNDO_LASTS } from '../progress.ts';
import { can, rightsOf, type Role } from '../roles.ts';
import { readWritten } from '../writing/written.ts';
import { readActivity } from './activity.ts';
import { readBell, readFresh } from './bell.ts';
import { readBoard, readPost, setFollow, setVote } from './board.ts';
import { addComment, readComments, setHelped } from './comments.ts';
import type { Database } from './db/index.ts';
import {
	change,
	comment,
	decision,
	crash,
	epic,
	person,
	photo,
	picture,
	post,
	task,
	test
} from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import {
	justHidPost,
	removePhoto,
	setCommentHidden,
	setPostHidden,
	type Outcome
} from './hiding.ts';
import { decideHeld, mergePosts, readHold, undoDecision } from './moderation.ts';
import { putPhotoBack, readPhoto, setPhoto } from './photos.ts';
import { readPicture } from './pictures.ts';
import { addPost } from './posting.ts';
import { collectData, deleteAccount, readFollowed, readTheirPosts } from './profile.ts';
import { findSimilar } from './similar.ts';
import { moveTo, takeBack } from './steps.ts';

let db: Database;
let turn = 0;
/** Now, so that what the bell reads comes after what the tests write. */
const later = (more: number) => new Date(Date.now() + more);
const TOO_LATE = UNDO_LASTS + 1000;

interface Someone {
	id: string;
	role: Role;
	rights: ReturnType<typeof rightsOf>;
}
async function newPerson(role: Role = 'resident', more: Partial<typeof person.$inferInsert> = {}) {
	const [one] = await db
		.insert(person)
		.values({ username: `hide${String(++turn)}.test`, role, ...more })
		.returning({ id: person.id });
	return { id: one?.id ?? '', role, rights: rightsOf(role) };
}

const file = new Uint8Array([1, 2, 3]);
const drawn = { adult: false, width: 2, height: 1, large: file, small: file, blurred: file };
const write = (by: Someone, { title = 'Slow doors', held = false } = {}) =>
	addPost(db, by.id, { kind: 'problem', title, body: 'x', steps: '', viewer: '', why: '' }, [], {
		held
	});

let author: Someone;
let moderator: Someone;
let another: Someone;
let manager: Someone;
let id: number;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

beforeEach(async () => {
	await db.delete(post);
	await db.delete(crash);
	await db.delete(change);
	await db.delete(task);
	await db.delete(epic);
	await db.delete(test);
	[author, moderator, another, manager] = await Promise.all([
		newPerson(),
		newPerson('moderator'),
		newPerson('moderator'),
		newPerson('manager')
	]);
	id = await write(author);
});

const turnPost = (by: Someone, hide: boolean, now?: Date, about = id): Promise<Outcome> =>
	setPostHidden(db, by, 'problems', about, hide, now);
const read = (viewer?: Someone, about = id) =>
	readPost(db, 'problems', about, viewer?.id, can(viewer, 'moderation'));
const news = async (who: Someone) => (await readBell(db, who.id)).map((row) => row.news);
const decided = async () =>
	(await db.select().from(decision).orderBy(decision.id)).map(({ what, undoneAt }) => [
		what,
		undoneAt !== null
	]);

describe('a hidden post', () => {
	it('leaves everything but its own page, for its author and the moderators', async () => {
		const fan = await newPerson();
		await setVote(db, 'problems', id, fan.id, true);
		await setFollow(db, 'problems', id, fan.id, true);
		expect(await turnPost(moderator, true)).toBe('done');

		const list = await readBoard(db, 'problems', { text: 'doors', sort: 'new', rows: 10 });
		expect(list).toMatchObject({ posts: [], total: 0 });
		expect(await findSimilar(db, { kind: 'problem', title: 'Slow doors' })).toEqual([]);
		expect((await readFollowed(db, fan.id, 20)).posts).toEqual([]);
		expect(await read()).toBeUndefined();
		expect(await read(fan)).toBeUndefined();
		expect(await read(author)).toMatchObject({ hidden: 'rejected', mine: true });
		expect(await read(another)).toMatchObject({ hidden: 'rejected', mine: false });
		expect((await readTheirPosts(db, author.id, 20)).posts).toMatchObject([{ hidden: 'rejected' }]);

		// Nobody votes, follows, writes or works on it meanwhile.
		expect(await setVote(db, 'problems', id, fan.id, false)).toBe(false);
		expect(await setFollow(db, 'problems', id, fan.id, false)).toBe(false);
		expect(await addComment(db, 'problems', id, author.id, 'x')).toBe(false);
		const work = await moveTo(db, 'problems', id, manager, { from: 'new', to: 'review' });
		expect(work).toEqual({ refused: 'gone' });
	});

	it('comes back with everything it had', async () => {
		const fan = await newPerson();
		await setVote(db, 'problems', id, fan.id, true);
		await addComment(db, 'problems', id, manager.id, 'Since when?', [], { question: true });
		const moved = await moveTo(db, 'problems', id, manager, { from: 'new', to: 'review' });
		await turnPost(moderator, true);
		const step = 'step' in moved ? moved.step : 0;
		expect(await takeBack(db, 'problems', id, step, manager.id)).toBeUndefined();

		await turnPost(moderator, false);
		expect(await read(fan)).toMatchObject({ votes: 2, voted: true, comments: 1, status: 'review' });
		expect((await readComments(db, id, 10)).pinned).toMatchObject({ fromTeam: true });
		expect(await takeBack(db, 'problems', id, step, manager.id)).toBeDefined();
	});

	it('is an Undo for who hid it a moment ago, and a decision for everyone else', async () => {
		await turnPost(moderator, true);
		expect(await justHidPost(db, moderator.id, id)).toBe(true);
		expect(await justHidPost(db, another.id, id)).toBe(false);
		expect(await justHidPost(db, moderator.id, id, later(TOO_LATE))).toBe(false);

		await turnPost(moderator, false);
		expect(await decided()).toEqual([['hide', true]]);
		await turnPost(moderator, true);
		await turnPost(another, false);
		await turnPost(moderator, true);
		await turnPost(moderator, false, later(TOO_LATE));
		expect(await decided()).toEqual([
			['hide', true],
			['hide', false],
			['publish', false],
			['hide', false],
			['publish', false]
		]);
		expect(await read()).toBeDefined();
	});

	it('is decided once, however many press', async () => {
		expect(await turnPost(moderator, true)).toBe('done');
		expect(await turnPost(another, true)).toBe('done');
		expect(await decided()).toEqual([['hide', false]]);
		expect(await turnPost(another, false)).toBe('done');
		expect(await turnPost(moderator, false)).toBe('done');
		expect(await decided()).toHaveLength(2);
	});

	it('is told to its author only, who hears nothing else about it', async () => {
		const fan = await newPerson();
		await setVote(db, 'problems', id, fan.id, true);
		await moveTo(db, 'problems', id, manager, { from: 'new', to: 'review' }, later(1));
		expect(await news(fan)).toMatchObject([[{ what: 'status' }]]);

		await turnPost(moderator, true, later(2));
		expect(await news(author)).toEqual([[{ what: 'hidden' }]]);
		expect(await news(fan)).toEqual([]);

		await turnPost(moderator, false, later(3));
		expect(await news(author)).toMatchObject([[{ what: 'status' }]]);
		await turnPost(moderator, true, later(4));
		await turnPost(another, false, later(5));
		expect(await news(author)).toMatchObject([[{ what: 'status' }, { what: 'published' }]]);
		expect(await news(fan)).toMatchObject([[{ what: 'status' }]]);
	});

	it('can be one that was refused in the queue: it is published from its page too', async () => {
		const waits = await write(author, { title: 'Waits', held: true });
		expect(await turnPost(moderator, true, undefined, waits)).toBe('gone');
		expect(await turnPost(moderator, false, undefined, waits)).toBe('gone');
		const refused = await decideHeld(db, moderator, waits, 'reject');
		expect(await justHidPost(db, moderator.id, waits)).toBe(false);
		expect(await turnPost(moderator, false, undefined, waits)).toBe('done');
		expect(await read(undefined, waits)).toBeDefined();
		// The queue is not where that is taken back any more.
		expect(await undoDecision(db, moderator, refused?.id ?? 0)).toBeUndefined();
		const [, published] = await db.select().from(decision).orderBy(decision.id);
		expect(await undoDecision(db, moderator, published?.id ?? 0)).toBeUndefined();
		expect(await read(undefined, waits)).toBeDefined();
	});

	it('is not one that is part of another, nor one of the other list', async () => {
		const into = await write(author, { title: 'Doors are slow' });
		await mergePosts(db, manager, id, into);
		expect(await turnPost(moderator, true)).toBe('gone');
		expect(await setPostHidden(db, moderator, 'ideas', into, true)).toBe('gone');
		expect(await turnPost(moderator, true, undefined, 999_999)).toBe('gone');
	});

	it('makes the next post of a new account wait again', async () => {
		const born = later(-24 * 60 * 60 * 1000)
			.toISOString()
			.slice(0, 10);
		const newcomer = await newPerson('resident', { born, paymentInfo: false });
		const first = await write(newcomer, { held: true });
		await decideHeld(db, moderator, first, 'publish');
		expect(await readHold(db, newcomer.id)).toMatchObject({ held: false });
		await turnPost(moderator, true, undefined, first);
		expect(await readHold(db, newcomer.id)).toMatchObject({ held: true });
		await turnPost(moderator, false, undefined, first);
		expect(await readHold(db, newcomer.id)).toMatchObject({ held: false });
	});
});

describe('what someone may hide', () => {
	it('needs the right, and is never their own', async () => {
		for (const role of ['resident', 'tester', 'qa'] as const) {
			expect(await turnPost(await newPerson(role), true)).toBe('not-theirs');
		}
		const mine = await write(moderator);
		expect(await turnPost(moderator, true, undefined, mine)).toBe('not-theirs');
		const founder = await newPerson('founder');
		const theirs = await write(founder);
		expect(await turnPost(founder, true, undefined, theirs)).toBe('not-theirs');
		expect(await read()).toBeDefined();
	});

	it('is of the team for a project manager or a founder only, to show again too', async () => {
		const ofTeam = await write(another);
		const developer = await newPerson('developer');
		for (const by of [moderator, developer]) {
			expect(await turnPost(by, true, undefined, ofTeam)).toBe('not-theirs');
		}
		expect(await turnPost(manager, true, undefined, ofTeam)).toBe('done');
		for (const by of [moderator, another]) {
			expect(await turnPost(by, false, undefined, ofTeam)).toBe('not-theirs');
		}
		expect(await turnPost(await newPerson('founder'), false, undefined, ofTeam)).toBe('done');
	});

	it('can be of someone whose account is deleted', async () => {
		await deleteAccount(db, author.id);
		expect(await turnPost(moderator, true)).toBe('done');
		expect(await read(moderator)).toMatchObject({ author: null, fromTeam: false });
	});
});

describe('a hidden comment', () => {
	const say = async (by: Someone, body = 'Rude', more = {}, pictures: (typeof drawn)[] = []) => {
		await addComment(db, 'problems', id, by.id, body, pictures, more);
		const [added] = await db
			.select({ id: comment.id })
			.from(comment)
			.where(eq(comment.body, body))
			.orderBy(comment.id);
		return added?.id ?? 0;
	};
	const turnComment = (by: Someone, about: number, hide: boolean, now?: Date) =>
		setCommentHidden(db, by, id, about, hide, now);
	const seenBy = async (viewer?: Someone, now?: Date) =>
		(await readComments(db, id, 50, viewer?.id, can(viewer, 'moderation'), now)).rows;

	it('is there for its author and the moderators only, and counts no more', async () => {
		const writer = await newPerson();
		const rude = await say(writer);
		await say(author, 'Same here');
		expect(await turnComment(moderator, rude, true)).toBe('done');

		for (const other of [undefined, author, await newPerson('qa')]) {
			const seen = await seenBy(other);
			expect(seen.map((one) => one.written)).toEqual([readWritten('Same here')]);
			expect(await read(other)).toMatchObject({ comments: 1 });
		}
		expect(await seenBy(writer)).toMatchObject([{ hidden: true, mine: true, justHid: false }, {}]);
		expect(await seenBy(moderator)).toMatchObject([{ hidden: true, justHid: true }, {}]);
		expect(await seenBy(another)).toMatchObject([{ hidden: true, justHid: false }, {}]);
		expect(await seenBy(moderator, later(TOO_LATE))).toMatchObject([{ justHid: false }, {}]);

		expect(await turnComment(another, rude, false)).toBe('done');
		expect(await seenBy()).toMatchObject([{ hidden: false }, {}]);
		expect(await read()).toMatchObject({ comments: 2 });
		expect(await decided()).toEqual([
			['hide-comment', false],
			['show-comment', false]
		]);
	});

	it('leaves nothing but a mark in the log once it is undone', async () => {
		const rude = await say(author);
		await turnComment(moderator, rude, true);
		await turnComment(moderator, rude, false);
		expect(await decided()).toEqual([['hide-comment', true]]);
		expect(await seenBy()).toMatchObject([{ hidden: false }]);
	});

	it('keeps its pictures from everyone else', async () => {
		const rude = await say(author, 'Look', {}, [drawn]);
		const [shown] = await db.select({ id: picture.id }).from(picture);
		const look = async (viewer?: Someone) => {
			const mayModerate = can(viewer, 'moderation');
			const found = await readPicture(db, shown?.id ?? '', 'large', viewer?.id, mayModerate);
			return found && [...found];
		};
		await turnComment(moderator, rude, true);
		expect(await look()).toBeUndefined();
		expect(await look(await newPerson())).toBeUndefined();
		expect(await look(await newPerson('qa'))).toBeUndefined();
		expect(await look(author)).toEqual([...file]);
		expect(await look(moderator)).toEqual([...file]);
		await turnComment(moderator, rude, false);
		expect(await look()).toEqual([...file]);
	});

	it('is no answer to the team any more, and no news', async () => {
		const question = await say(manager, 'Since when?', { question: true });
		const writer = await newPerson();
		const answer = await say(writer, 'Since you came', { answerTo: question });
		await setHelped(db, id, answer, manager.id, true, later(1));
		expect((await readComments(db, id, 10)).pinned).toBeUndefined();
		expect(await news(writer)).toEqual([[{ what: 'helped' }]]);
		expect(await news(manager)).toMatchObject([[{ what: 'answer' }]]);

		await turnComment(moderator, answer, true);
		expect((await readComments(db, id, 10)).pinned).toMatchObject({ id: question, answers: [] });
		expect(await news(writer)).toEqual([]);
		expect(await news(manager)).toEqual([]);
		// What local chat says in Second Life comes from here.
		for (const { id: who } of [writer, manager]) {
			expect(await readFresh(db, who, new Date(0), later(1000))).toEqual([]);
		}
		expect(await setHelped(db, id, answer, manager.id, false)).toBe(false);

		await turnComment(moderator, answer, false);
		expect(await news(writer)).toEqual([[{ what: 'helped' }]]);
	});

	it('is not one of theirs, nor of the team, nor one that is gone', async () => {
		const own = await say(moderator, 'Mine');
		expect(await turnComment(moderator, own, true)).toBe('not-theirs');
		expect(await turnComment(another, own, true)).toBe('not-theirs');
		expect(await turnComment(author, own, true)).toBe('not-theirs');
		expect(await turnComment(manager, own, true)).toBe('done');
		expect(await turnComment(another, own, false)).toBe('not-theirs');
		expect(await seenBy(moderator)).toMatchObject([{ hidden: true, mine: true }]);

		const question = await say(another, 'Where?', { question: true });
		expect(await turnComment(manager, question, true)).toBe('not-theirs');
		expect(await turnComment(manager, 999_999, true)).toBe('gone');
		const elsewhere = await write(author, { title: 'Elsewhere' });
		expect(await setCommentHidden(db, manager, elsewhere, own, false)).toBe('gone');
	});
});

describe('a photo that a moderator removes', () => {
	const current = async (who: Someone) =>
		(await db.select({ id: person.photoId }).from(person).where(eq(person.id, who.id)))[0]?.id;
	const beside = async (who: Someone) => {
		await addComment(db, 'problems', id, who.id, `By ${who.id}`);
		const { rows } = await readComments(db, id, 50, who.id);
		return rows.find((one) => one.mine)?.id ?? 0;
	};

	it('is gone for good, and they can send another one', async () => {
		const said = await beside(author);
		await setPhoto(db, author.id, file);
		const before = (await current(author)) ?? '';
		await setPhoto(db, author.id, new Uint8Array([4]));
		const now = (await current(author)) ?? '';

		expect(await removePhoto(db, moderator, id, said, now)).toBe('done');
		expect(await current(author)).toBeNull();
		expect(await readPhoto(db, now)).toBeUndefined();
		expect(await putPhotoBack(db, author.id, now)).toBe(false);
		expect(await putPhotoBack(db, author.id, before)).toBe(false);
		expect(await db.$count(photo, eq(photo.personId, author.id))).toBe(0);

		await setPhoto(db, author.id, file);
		expect(await current(author)).toBeTruthy();
	});

	it('is the one they looked at', async () => {
		const said = await beside(author);
		await setPhoto(db, author.id, file);
		const old = (await current(author)) ?? '';
		await setPhoto(db, author.id, file);
		expect(await removePhoto(db, moderator, id, said, old)).toBe('done');
		expect(await current(author)).toBeTruthy();
		expect(await readActivity(db, 5)).toMatchObject({ rows: [] });
	});

	it('is never their own, nor of the team for a moderator', async () => {
		await setPhoto(db, another.id, file);
		const [said, now] = [await beside(another), (await current(another)) ?? ''];
		for (const by of [another, moderator, author]) {
			expect(await removePhoto(db, by, id, said, now)).toBe('not-theirs');
		}
		expect(await removePhoto(db, manager, id, said, now)).toBe('done');
		expect(await removePhoto(db, manager, id, 999_999, now)).toBe('gone');
	});
});

it('is in the activity log, one line each', async () => {
	await addComment(db, 'problems', id, author.id, 'Rude');
	const said = (await readComments(db, id, 10)).rows[0]?.id ?? 0;
	await setPhoto(db, author.id, file);
	const [sent] = await db.select({ id: photo.id }).from(photo).where(eq(photo.personId, author.id));
	await setCommentHidden(db, moderator, id, said, true, later(1));
	await removePhoto(db, moderator, id, said, sent?.id ?? '', later(2));
	await setPostHidden(db, moderator, 'problems', id, true, later(3));
	await setPostHidden(db, moderator, 'problems', id, false, later(4));
	const [who] = await db
		.select({ username: person.username })
		.from(person)
		.where(eq(person.id, author.id));
	expect((await readActivity(db, 10)).rows.map((row) => row.deed)).toMatchObject([
		{ is: 'hide', post: { id }, undone: true },
		{ is: 'photo', username: who?.username },
		{ is: 'hide-comment', post: { id }, undone: false }
	]);
});

describe('an account that leaves', () => {
	it('takes what only it saw, and leaves what others were part of', async () => {
		const refused = await write(author, { title: 'Refused', held: true });
		await decideHeld(db, moderator, refused, 'reject');
		await addComment(db, 'problems', id, author.id, 'Rude');
		const said = (await readComments(db, id, 10)).rows[0]?.id ?? 0;
		await setCommentHidden(db, moderator, id, said, true);
		await setPostHidden(db, moderator, 'problems', id, true);

		await deleteAccount(db, author.id);
		expect((await db.select({ id: post.id }).from(post)).map((one) => one.id)).toEqual([id]);
		expect(await db.$count(comment)).toBe(0);
	});

	it('finds in its data what the team hid', async () => {
		await addComment(db, 'problems', id, author.id, 'Rude');
		const said = (await readComments(db, id, 10)).rows[0]?.id ?? 0;
		await setPhoto(db, author.id, file);
		const [sent] = await db
			.select({ id: photo.id })
			.from(photo)
			.where(eq(photo.personId, author.id));
		await removePhoto(db, moderator, id, said, sent?.id ?? '');
		await setCommentHidden(db, moderator, id, said, true);
		const data = await collectData(db, author.id, 'https://hub.test');
		expect(data?.account).toMatchObject({ rolesGiven: [], photo: null });
		expect(data?.account.photosRemovedByTheTeamOn).toHaveLength(1);
		expect(data?.comments[0]?.hiddenByTheTeamOn).toBeInstanceOf(Date);
	});
});
