import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { rightsOf, type Holder, type Role } from '../roles.ts';
import { markAllRead, markRead } from './bell.ts';
import { readBoard, readPost, setFollow, setVote } from './board.ts';
import { addComment, readComments, removeComment } from './comments.ts';
import type { Database } from './db/index.ts';
import {
	comment,
	decision,
	follow,
	knownBrowser,
	person,
	photo,
	post,
	session,
	task,
	taskRead,
	vote
} from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { setRole } from './members.ts';
import { decideHeld, mergePosts } from './moderation.ts';
import { setPhoto } from './photos.ts';
import { addPost } from './posting.ts';
import {
	collectData,
	deleteAccount,
	readFollowed,
	readMine,
	readTheirPosts,
	setShowAdult
} from './profile.ts';
import { keepBrowser } from './sign-in/browsers.ts';
import { openSession } from './sign-in/sessions.ts';
import { moveTo } from './steps.ts';

let db: Database;
let turn = 0;
type Someone = Holder & { id: string };
let me: Someone;
let other: Someone;
let moderator: Someone;

async function newPerson(role: Role = 'resident', avatarKey: string | null = randomUUID()) {
	const [one] = await db
		.insert(person)
		.values({ username: `profile${String(++turn)}.test`, role, avatarKey })
		.returning({ id: person.id });
	return { id: one?.id ?? '', rights: rightsOf(role) };
}
const file = new Uint8Array([1]);
const drawn = { adult: false, width: 2, height: 1, large: file, small: file, blurred: file };
const write = (by: Someone, title: string, { held = false, pictures = [drawn] } = {}) =>
	addPost(
		db,
		by.id,
		{ kind: 'problem', title, body: 'It broke', steps: '', viewer: '', why: '' },
		pictures,
		{ held }
	);
const titles = (rows: { title: string }[]) => rows.map((row) => row.title);

beforeAll(async () => {
	db = await openForTests();
}, 60_000);
beforeEach(async () => {
	await db.delete(post);
	await db.update(person).set({ role: 'resident' });
	me = await newPerson();
	other = await newPerson();
	moderator = await newPerson('moderator');
});

describe('my posts', () => {
	it('are mine only, the newest first, with those nobody else sees', async () => {
		const first = await write(me, 'Doors open twice');
		const waits = await write(me, 'Rain falls upwards', { held: true });
		const refused = await write(me, 'Buy my cars', { held: true });
		await decideHeld(db, moderator, refused, 'reject');
		await write(other, 'Hats float');
		const { posts: rows, more } = await readTheirPosts(db, me.id, 20);
		expect(more).toBe(false);
		expect(rows.map((row) => [row.id, row.hidden])).toEqual([
			[refused, 'rejected'],
			[waits, 'held'],
			[first, null]
		]);
		expect(await readMine(db, me.id)).toMatchObject({ posts: 3, followed: 1 });
		const short = await readTheirPosts(db, me.id, 1);
		expect([titles(short.posts), short.more]).toEqual([['Buy my cars'], true]);
	});
});

describe('what I follow', () => {
	it('is what I wrote, voted for or gave a star, without what I put out', async () => {
		await write(me, 'Doors open twice');
		const voted = await write(other, 'Hats float');
		const starred = await write(other, 'Shoes squeak');
		const out = await write(other, 'Clouds are square');
		await write(other, 'Nobody cares');
		await setVote(db, 'problems', voted, me.id, true);
		await setFollow(db, 'problems', starred, me.id, true);
		await setVote(db, 'problems', out, me.id, true);
		await setFollow(db, 'problems', out, me.id, false);

		const { posts: rows } = await readFollowed(db, me.id, 20);
		expect(titles(rows).sort()).toEqual(['Doors open twice', 'Hats float', 'Shoes squeak']);
		expect((await readMine(db, me.id)).followed).toBe(3);
		// The same as the star of each page.
		for (const { id } of (await readBoard(db, 'problems', { text: '', sort: 'new', rows: 20 }))
			.posts) {
			const { followed } = (await readPost(db, 'problems', id, me.id)) ?? {};
			expect(followed).toBe(rows.some((row) => row.id === id));
		}
	});

	it('begins with what changed last, and leaves out what the lists do not have', async () => {
		const old = await write(me, 'Doors open twice');
		await write(me, 'Hats float');
		await write(me, 'Rain falls upwards', { held: true });
		const goes = await write(me, 'Shoes squeak');
		await mergePosts(db, moderator, goes, old);
		await moveTo(
			db,
			'problems',
			old,
			moderator,
			{ from: 'new', to: 'review' },
			new Date(Date.now() + 60_000)
		);
		const { posts } = await readFollowed(db, me.id, 20);
		expect(titles(posts)).toEqual(['Doors open twice', 'Hats float']);
	});

	it('keeps the row of a star that was just put out, but nothing hidden', async () => {
		const one = await write(other, 'Hats float');
		const two = await write(other, 'Shoes squeak');
		const waits = await write(other, 'Rain falls upwards', { held: true });
		await setFollow(db, 'problems', one, me.id, true);
		await setFollow(db, 'problems', two, me.id, true);
		await setFollow(db, 'problems', one, me.id, false);
		const { posts } = await readFollowed(db, me.id, 20, [one, two, waits]);
		expect(posts.map((row) => [row.title, row.followed])).toEqual([
			['Shoes squeak', true],
			['Hats float', false]
		]);
		expect(titles((await readFollowed(db, me.id, 20)).posts)).toEqual(['Shoes squeak']);
	});
});

describe('my data', () => {
	it('is all there is about me, and nobody else', async () => {
		const mine = await write(me, 'Doors open twice');
		const theirs = await write(other, 'Hats float');
		await write(me, 'Rain falls upwards', { held: true });
		await addComment(db, 'problems', theirs, me.id, 'Here too', [drawn]);
		await addComment(db, 'problems', theirs, other.id, 'Not a word of mine');
		await setVote(db, 'problems', theirs, me.id, true);
		await setFollow(db, 'problems', theirs, me.id, false);
		const [readAt, allReadAt] = [
			new Date('2026-12-02T10:00:00Z'),
			new Date('2026-12-01T10:00:00Z')
		];
		await markRead(db, me.id, theirs, readAt);
		await markRead(db, other.id, mine, readAt);
		await markAllRead(db, me.id, allReadAt);
		const [{ id: taskId } = { id: 0 }] = await db
			.insert(task)
			.values({ title: 'Paint the door' })
			.returning({ id: task.id });
		await db.insert(taskRead).values([
			{ taskId, personId: me.id, at: readAt },
			{ taskId, personId: other.id, at: readAt }
		]);
		await setPhoto(db, me.id, file);
		await setShowAdult(db, me.id, true);
		await setRole(db, moderator, me.id, 'tester');
		await setRole(db, moderator, me.id, 'resident');
		const [{ avatarKey, username } = { avatarKey: null, username: '' }] = await db
			.select()
			.from(person)
			.where(eq(person.id, me.id));
		await openSession(
			db,
			{ key: avatarKey ?? '', username },
			{ country: 'FR', browser: 'my browser' }
		);

		const data = await collectData(db, me.id, 'https://hub.example');
		expect(data).toMatchObject({
			account: {
				username,
				role: 'resident',
				rolesGiven: [
					{ before: 'resident', after: 'tester' },
					{ before: 'tester', after: 'resident' }
				]
			},
			settings: { showAdultContent: true },
			signedIn: [{ country: 'FR' }],
			knownBrowsers: [{ lastSignedInOn: expect.any(Date) as unknown }],
			posts: [
				{
					title: 'Doors open twice',
					body: 'It broke',
					status: 'new',
					address: `https://hub.example/problems/${String(mine)}`
				},
				{ title: 'Rain falls upwards', status: 'held' }
			],
			comments: [{ on: { title: 'Hats float' }, body: 'Here too' }],
			follows: [{ title: 'Hats float', follows: false }],
			newsRead: {
				allOfItOn: allReadAt,
				posts: [{ title: 'Hats float', readOn: readAt }],
				elsewhere: [{ what: 'a task', number: taskId, readOn: readAt }]
			}
		});
		expect(data?.votes).toHaveLength(3);
		expect(data?.posts[0]?.pictures).toHaveLength(1);
		expect(data?.comments[0]?.pictures[0]).toMatch(
			/^https:\/\/hub\.example\/pictures\/[0-9a-f-]{36}\/large$/
		);
		const text = JSON.stringify(data);
		expect(text).not.toContain('Not a word of mine');
		// What the hub never shows, to them neither.
		expect(text).not.toContain(avatarKey);
		const [kept] = await db.select().from(session).where(eq(session.personId, me.id));
		expect(text).not.toContain(kept?.tokenHash);
	});
});

describe('deleting my account', () => {
	it('keeps what everyone reads, without my name, and nothing else', async () => {
		const mine = await write(me, 'Doors open twice');
		const theirs = await write(other, 'Hats float');
		const waits = await write(me, 'Rain falls upwards', { held: true });
		const refused = await write(me, 'Buy my cars', { held: true });
		await decideHeld(db, moderator, refused, 'reject');
		await addComment(db, 'problems', theirs, me.id, 'Here too');
		await addComment(db, 'problems', theirs, me.id, 'Oops');
		const oops = (await readComments(db, theirs, 10)).rows[1]?.id ?? 0;
		await removeComment(db, theirs, oops, me.id);
		await setVote(db, 'problems', theirs, me.id, true);
		await setFollow(db, 'problems', theirs, me.id, true);
		await setPhoto(db, me.id, file);
		await keepBrowser(db, 'my browser', { id: me.id, avatarKey: randomUUID() }, new Date());

		expect(await deleteAccount(db, me.id)).toBe(true);
		expect(await db.$count(person, eq(person.id, me.id))).toBe(0);
		expect(await readPost(db, 'problems', mine)).toMatchObject({ author: null, votes: 0 });
		expect((await readComments(db, theirs, 10)).rows).toMatchObject([
			{ author: null, written: expect.anything() as unknown }
		]);
		expect(await db.$count(comment, eq(comment.id, oops))).toBe(0);
		expect(await db.$count(post, eq(post.id, waits))).toBe(0);
		expect(await db.$count(post, eq(post.id, refused))).toBe(0);
		for (const [table, column] of [
			[vote, vote.personId],
			[follow, follow.personId],
			[photo, photo.personId],
			[session, session.personId],
			[knownBrowser, knownBrowser.personId]
		] as const) {
			expect(await db.$count(table, eq(column, me.id))).toBe(0);
		}
		expect((await readPost(db, 'problems', theirs))?.votes).toBe(1);
	});

	it('of someone of the team keeps what they decided', async () => {
		const id = await write(me, 'Doors open twice', { held: true });
		await decideHeld(db, moderator, id, 'publish');
		expect(await deleteAccount(db, moderator.id)).toBe(true);
		expect(await db.select().from(decision).where(eq(decision.postId, id))).toMatchObject([
			{ what: 'publish', personId: null }
		]);
	});

	it('is not for the only founder, whoever is made up', async () => {
		const founder = await newPerson('founder');
		await newPerson('founder', null);
		expect(await deleteAccount(db, founder.id)).toBe(false);
		expect(await db.$count(person, eq(person.id, founder.id))).toBe(1);
		// Anyone else can still leave.
		expect(await deleteAccount(db, me.id)).toBe(true);
		await newPerson('founder');
		expect(await deleteAccount(db, founder.id)).toBe(true);
	});
});
