import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FeedPlace } from '../feed.ts';
import { rightsOf, type Role } from '../roles.ts';
import { readActivity } from './activity.ts';
import { markAllRead, readWholeBell } from './bell.ts';
import { readBoard } from './board.ts';
import type { Database } from './db/index.ts';
import { feedComment, feedLike, feedPost, feedRead, person, picture, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import {
	addFeedComment,
	addFeedPost,
	editFeedComment,
	editFeedPost,
	eraseRemovedFromFeed,
	markFeedRead,
	putBackInFeed,
	readFeed,
	readFeedNews,
	readFeedPicture,
	readFeedPost,
	removeFromFeed,
	setLike,
	setPinned
} from './feed.ts';
import { mergePosts } from './moderation.ts';
import { readPicture } from './pictures.ts';
import { addPost } from './posting.ts';
import { collectData, deleteAccount } from './profile.ts';
import { readRequestPicture } from './requests.ts';

let db: Database;
let turn = 0;
type Someone = Awaited<ReturnType<typeof newPerson>>;
let nova: Someone;
let juniper: Someone;
let manager: Someone;

async function newPerson(role: Role) {
	const username = `feed${String(++turn)}.test`;
	const [one] = await db.insert(person).values({ username, role }).returning({ id: person.id });
	return { id: one?.id ?? '', username, role, rights: rightsOf(role) };
}

beforeAll(async () => {
	db = await openForTests();
}, 60_000);
beforeEach(async () => {
	await db.delete(feedPost);
	nova = await newPerson('developer');
	juniper = await newPerson('qa');
	manager = await newPerson('manager');
});

const HOUR = 60 * 60 * 1000;
const START = Date.parse('2027-03-01T10:00:00Z');
/** So many hours after the first one. */
const at = (hours: number) => new Date(START + hours * HOUR);
const file = new Uint8Array([1]);
const drawn = { adult: false, width: 2, height: 1, large: file, small: file, blurred: file };

const write = (body = 'The camera', by = nova, hours = 0, pictures = [drawn]) =>
	addFeedPost(db, by.id, { body }, pictures, at(hours));
const under = async (id: number, body = 'Nice', by = juniper, hours = 1) => {
	await addFeedComment(db, by.id, id, body, at(hours));
	const [last] = (await db.select().from(feedComment).where(eq(feedComment.body, body))).slice(-1);
	return last?.id ?? 0;
};
const wall = async (by = nova, place: Partial<FeedPlace> = {}, hours = 2) =>
	(await readFeed(db, by, { rows: 20, all: [], ...place }, at(hours))).posts;
const news = (who: Someone) => readFeedNews(db, who);
const problem = async (title: string) =>
	addPost(
		db,
		nova.id,
		{ kind: 'problem', title, body: 'It broke', steps: '', viewer: '', why: '' },
		[]
	);

describe('the wall', () => {
	it('has the pinned post on top, then the newest first', async () => {
		const [first, second, third] = [
			await write('One', nova, 0),
			await write('Two', juniper, 1),
			await write('Three', nova, 2)
		];
		expect((await wall()).map(({ id }) => id)).toEqual([third, second, first]);
		await setPinned(db, first, true, at(3));
		expect((await wall()).map(({ id }) => id)).toEqual([first, third, second]);
		// One at a time.
		await setPinned(db, second, true, at(4));
		expect((await wall()).map(({ pinned }) => pinned)).toEqual([true, false, false]);
		expect((await wall())[0]?.id).toBe(second);
		// It is not the pinned one any more: nothing to take down.
		await setPinned(db, first, false, at(5));
		expect((await wall())[0]?.id).toBe(second);
		await setPinned(db, second, false, at(5));
		expect((await wall()).map(({ id }) => id)).toEqual([third, second, first]);
		expect(await setPinned(db, 999_999, true)).toBe(false);
	});

	it('shows so many, or only one', async () => {
		const [first, second] = [await write('One'), await write('Two', nova, 1)];
		expect(await readFeed(db, nova, { rows: 1, all: [] })).toMatchObject({
			posts: [{ id: second }],
			more: true
		});
		expect(await wall(nova, { rows: 1, post: first })).toMatchObject([{ id: first }]);
		expect(await wall(nova, { post: 999_999 })).toEqual([]);
	});

	it('says who wrote it, what they do in the team, and gives the words to them alone', async () => {
		const id = await write('Ask **@' + juniper.username + '**, or @' + manager.username);
		expect(await wall()).toMatchObject([
			{
				id,
				author: nova.username,
				role: 'developer',
				mine: true,
				typed: expect.stringContaining('**@') as string,
				pictures: [{ width: 2 }],
				edited: false
			}
		]);
		const [seen] = await wall(juniper);
		expect(seen).toMatchObject({ mine: false, typed: '' });
		// The name of someone of the team is in bold.
		expect(seen?.written[0]).toMatchObject({
			inside: [
				{ kind: 'text' },
				{ kind: 'bold' },
				{ kind: 'text', text: ', or ' },
				{ kind: 'bold', inside: [{ text: `@${manager.username}` }] }
			]
		});
		// They are not in the team any more: their words stay, with their name.
		await db.update(person).set({ role: 'resident' }).where(eq(person.id, nova.id));
		expect(await wall(juniper)).toMatchObject([{ author: nova.username, role: null }]);
	});

	it('shows the first comments, and all of them when they are asked for', async () => {
		const [id, other] = [await write(), await write('Other', nova, 1)];
		for (const [index, body] of ['a', 'b', 'c', 'd'].entries()) {
			await under(id, body, juniper, 1 + index);
			await under(other, body, juniper, 1 + index);
		}
		// One more is not worth a button.
		expect((await wall())[1]?.shown).toHaveLength(4);
		await under(id, 'e', nova, 6);
		await under(other, 'e', nova, 6);
		expect(await wall(nova, { all: [other] })).toMatchObject([
			{ comments: 5, shown: [{}, {}, {}, {}, { mine: true, typed: 'e' }] },
			{ comments: 5, shown: [{}, { mine: false, typed: '' }, {}] }
		]);
		expect((await wall(nova, { all: [other] }))[1]?.shown).toHaveLength(3);
		expect((await wall(nova, { post: id }))[0]?.shown).toHaveLength(5);
	});

	it('says who likes a post, once each', async () => {
		const id = await write();
		await setLike(db, juniper.id, id, true, at(1));
		await setLike(db, juniper.id, id, true, at(2));
		await setLike(db, nova.id, id, true, at(3));
		expect(await wall()).toMatchObject([{ likes: [juniper.username, nova.username], liked: true }]);
		expect(await wall(manager)).toMatchObject([{ liked: false }]);
		await setLike(db, nova.id, id, false);
		expect(await wall()).toMatchObject([{ likes: [juniper.username], liked: false }]);
		expect(await setLike(db, nova.id, 999_999, true)).toBe(false);
	});
});

describe('the problem or the idea a post is about', () => {
	const send = (about: string, body = 'On it') => {
		const form = new FormData();
		form.set('body', body);
		form.set('about', about);
		return readFeedPost(db, form, nova.id);
	};

	it('is found by its number or its address, where it is now', async () => {
		const [id, into] = [await problem('Slow doors'), await problem('Doors are slow')];
		expect(await send(`#${String(id)}`)).toMatchObject({ postId: id });
		expect(await send(`https://hub.example/problems/${String(id)}`)).toMatchObject({ postId: id });
		expect(await send('')).toMatchObject({ postId: null });
		expect(await send('the doors')).toMatchObject({ why: 'about', about: 'the doors' });
		expect(await send('999999')).toMatchObject({ why: 'about', text: 'On it' });
		expect(await send('', ' ')).toMatchObject({ why: 'empty' });

		await addFeedPost(db, nova.id, { body: 'On it', postId: id });
		expect((await wall())[0]?.about).toMatchObject({ id, title: 'Slow doors', status: 'new' });
		await mergePosts(db, manager, id, into);
		expect((await wall())[0]?.about).toMatchObject({ id: into, title: 'Doors are slow' });
		expect(await send(String(id))).toMatchObject({ postId: into });
	});

	it('is not shown once everyone does not see it', async () => {
		const id = await problem('Secret doors');
		await addFeedPost(db, nova.id, { body: 'On it', postId: id });
		await db.update(post).set({ hidden: 'rejected' }).where(eq(post.id, id));
		expect((await wall())[0]?.about).toBeUndefined();
		expect(await send(String(id))).toMatchObject({ why: 'about' });
	});
});

describe('changing and removing', () => {
	it('is for whoever wrote it, and a change says so', async () => {
		const id = await write();
		const comment = await under(id);
		expect(await editFeedPost(db, juniper.id, id, { body: 'Mine now' })).toBe(false);
		expect(await editFeedComment(db, nova.id, comment, 'Mine now')).toBe(false);
		// The same words are no change.
		await editFeedPost(db, nova.id, id, { body: 'The camera' });
		await editFeedComment(db, juniper.id, comment, 'Nice');
		expect(await wall()).toMatchObject([{ edited: false, shown: [{ edited: false }] }]);
		await editFeedPost(db, nova.id, id, { body: 'The lens' }, { added: [drawn], kept: [] });
		await editFeedComment(db, juniper.id, comment, 'Very nice');
		expect(await wall()).toMatchObject([
			{ typed: 'The lens', edited: true, pictures: [{}], shown: [{ edited: true }] }
		]);
		expect(await removeFromFeed(db, juniper, 'post', id)).toBe(false);
		expect(await removeFromFeed(db, nova, 'comment', comment)).toBe(false);
	});

	it('leaves an hour to put it back, to whoever removed it alone', async () => {
		const id = await write();
		const comment = await under(id);
		expect(await removeFromFeed(db, nova, 'post', id, at(2))).toBe(true);
		expect(await wall(juniper)).toEqual([]);
		const [line] = await wall();
		expect(line).toMatchObject({ removed: true, typed: '', written: [], pictures: [], shown: [] });
		// Nothing goes under a post that is gone.
		expect(await addFeedComment(db, juniper.id, id, 'Late', at(2))).toBe(false);
		expect(await setLike(db, juniper.id, id, true)).toBe(false);
		expect(await setPinned(db, id, true)).toBe(false);
		expect(await editFeedPost(db, nova.id, id, { body: 'Again' })).toBe(false);

		expect(await putBackInFeed(db, juniper.id, 'post', id, at(2))).toBe(false);
		expect(await putBackInFeed(db, nova.id, 'post', id, at(2.9))).toBe(true);
		expect(await wall(juniper)).toMatchObject([{ comments: 1, shown: [{ id: comment }] }]);

		await removeFromFeed(db, juniper, 'comment', comment, at(3));
		expect(await wall(juniper, {}, 3)).toMatchObject([{ comments: 0, shown: [{ removed: true }] }]);
		expect(await wall(nova, {}, 3)).toMatchObject([{ comments: 0, shown: [] }]);
		await removeFromFeed(db, nova, 'post', id, at(3));
		expect(await putBackInFeed(db, nova.id, 'post', id, at(4.1))).toBe(false);
		expect(await wall(nova, {}, 4.1)).toEqual([]);
		await eraseRemovedFromFeed(db, at(4.1));
		expect(await db.$count(feedPost)).toBe(0);
	});

	it('of what someone else wrote is for who leads, and is in the activity log', async () => {
		const id = await write();
		const [comment, own] = [await under(id), await under(id, 'Mine', manager)];
		await removeFromFeed(db, manager, 'comment', own, at(2));
		const log = async () =>
			(await readActivity(db, 50)).rows.filter(({ deed }) => deed.is === 'feed');
		expect(await log()).toEqual([]);
		expect(await removeFromFeed(db, manager, 'comment', comment, at(3))).toBe(true);
		expect(await removeFromFeed(db, manager, 'post', id, at(4))).toBe(true);
		expect(await log()).toMatchObject([
			{ who: manager.username, deed: { what: 'post', username: nova.username, undone: false } },
			{ deed: { what: 'comment', username: juniper.username, undone: false } }
		]);
		// Whoever wrote it cannot put it back.
		expect(await putBackInFeed(db, nova.id, 'post', id, at(4))).toBe(false);
		expect(await putBackInFeed(db, manager.id, 'post', id, at(4))).toBe(true);
		expect(await log()).toMatchObject([{ deed: { undone: true } }, { deed: { undone: false } }]);
		expect(JSON.stringify(await log())).not.toContain('camera');
	});
});

describe('the news of the wall', () => {
	it('is a comment on their post, or their name, and never what they did', async () => {
		const id = await write('The **camera**');
		expect(await news(nova)).toEqual([]);
		await under(id, 'And I went on', nova, 1);
		expect(await news(nova)).toEqual([]);
		await under(id, `Look @${manager.username.toUpperCase()}!`, juniper, 2);
		const about = { kind: 'feed', id, title: 'The camera', at: at(2), unread: true };
		expect(await news(nova)).toEqual([{ ...about, what: 'commented', by: juniper.username }]);
		expect(await news(manager)).toEqual([{ ...about, what: 'named', by: juniper.username }]);
		// A new post tells nobody, nor a comment on someone else's.
		expect(await news(juniper)).toEqual([]);

		await write(`Thanks @${juniper.username}, and @${nova.username} who wrote this`, nova, 3);
		expect(await news(juniper)).toMatchObject([{ what: 'named', by: nova.username }]);
		expect(await news(nova)).toHaveLength(1);
		expect(await readWholeBell(db, nova)).toMatchObject([{ kind: 'feed', id }]);
	});

	it('is one line for a post, read with it, and gone with what it was about', async () => {
		const id = await write();
		await under(id, 'One', juniper, 1);
		const second = await under(id, 'Two', manager, 2);
		expect(await news(nova)).toMatchObject([{ at: at(2), by: manager.username }]);
		await removeFromFeed(db, manager, 'comment', second, at(2));
		expect(await news(nova)).toMatchObject([{ at: at(1), by: juniper.username, unread: true }]);
		await markFeedRead(db, nova.id, id, at(1));
		expect(await news(nova)).toMatchObject([{ unread: false }]);
		await under(id, 'Three', juniper, 3);
		// An old page takes nothing back.
		await markFeedRead(db, nova.id, id, at(0));
		expect(await news(nova)).toMatchObject([{ at: at(3), unread: true }]);
		await markAllRead(db, nova.id, at(3));
		expect(await news(nova)).toMatchObject([{ unread: false }]);
		await removeFromFeed(db, nova, 'post', id, at(4));
		expect(await news(nova)).toEqual([]);
		await markFeedRead(db, nova.id, 999_999, at(1));
		expect(await db.$count(feedRead)).toBe(1);
	});

	it('is for the team only', async () => {
		const resident = await newPerson('resident');
		const id = await write(`Hello @${resident.username} and @${juniper.username}`);
		await under(id);
		for (const role of ['resident', 'tester'] as const) {
			expect(await news({ ...nova, role })).toEqual([]);
			expect(await news({ ...juniper, role })).toEqual([]);
			expect(await news({ ...resident, role })).toEqual([]);
		}
	});
});

describe('what stays in the team', () => {
	it('is not in the search, and its pictures are for the team', async () => {
		const id = await write('Zebra crossing');
		for (const board of ['problems', 'ideas'] as const) {
			const found = await readBoard(db, board, { text: 'zebra', sort: 'new', rows: 20 });
			expect(found.posts).toEqual([]);
		}
		const [drawing] = await db.select().from(picture).where(eq(picture.feedPostId, id));
		const its = drawing?.id ?? '';
		expect(await readFeedPicture(db, its, 'large', juniper)).toBeDefined();
		for (const role of ['resident', 'tester'] as const) {
			expect(await readFeedPicture(db, its, 'large', { ...juniper, role })).toBeUndefined();
			// Whoever sent it has its address in their data.
			expect(await readFeedPicture(db, its, 'large', { ...nova, role })).toBeDefined();
		}
		// Nobody finds it as the picture of a post or of a request.
		expect(await readPicture(db, its, 'large', nova.id, true)).toBeUndefined();
		expect(await readRequestPicture(db, its, 'large', nova)).toBeUndefined();
		await removeFromFeed(db, nova, 'post', id);
		expect(await readFeedPicture(db, its, 'large', juniper)).toBeUndefined();
	});

	it('is in the data of who wrote it, and nothing says that there is a wall to anyone else', async () => {
		const id = await write('On the camera');
		await under(id, 'It works here');
		await setLike(db, juniper.id, id, true);
		const site = 'https://hub.example';
		const address = `${site}/feed?post=${String(id)}`;
		expect((await collectData(db, nova.id, site))?.teamFeed).toMatchObject({
			posts: [
				{ address, body: 'On the camera', pictures: [expect.stringContaining('/pictures/')] }
			],
			comments: [],
			likes: []
		});
		const theirs = await collectData(db, juniper.id, site);
		expect(theirs?.teamFeed).toMatchObject({
			comments: [{ under: address, body: 'It works here' }],
			likes: [{ address }]
		});
		expect(JSON.stringify(theirs)).not.toContain('On the camera');
		expect(await collectData(db, manager.id, site)).not.toHaveProperty('teamFeed');
	});

	it('stays without a name when an account is deleted, but for what was removed', async () => {
		const [id, gone] = [await write(), await write('Gone', nova, 1)];
		await under(id);
		await setLike(db, nova.id, id, true);
		await setLike(db, juniper.id, id, true);
		await removeFromFeed(db, nova, 'post', gone);
		await deleteAccount(db, nova.id);
		await deleteAccount(db, juniper.id);
		expect(await wall(manager)).toMatchObject([
			{ id, author: null, role: null, likes: [], shown: [{ author: null }] }
		]);
		expect(await db.$count(feedPost)).toBe(1);
		expect(await db.$count(feedLike)).toBe(0);
	});
});
