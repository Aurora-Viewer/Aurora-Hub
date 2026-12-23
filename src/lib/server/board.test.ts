import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Board, BoardSearch } from '../board.ts';
import { readBoard, readPost, searchWords, setFollow, setVote } from './board.ts';
import type { Database } from './db/index.ts';
import { comment, person, post, vote } from './db/schema.ts';
import { openForTests } from './db/testing.ts';

let db: Database;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

const list = (board: Board, search: Partial<BoardSearch> = {}) =>
	readBoard(db, board, { text: '', sort: 'popular', rows: 100, ...search });

describe('a list', () => {
	it('puts the most wanted first', async () => {
		const { posts } = await list('problems');
		const votes = posts.map((row) => row.votes);
		expect(votes).toEqual(votes.toSorted((a, b) => b - a));
		expect(posts[0]?.title).toMatch(/^Inventory window freezes/);
	});

	it('counts the votes and the comments of each post, not one times the other', async () => {
		const { posts } = await list('problems');
		for (const row of posts.slice(0, 5)) {
			expect(row.votes).toBe(await db.$count(vote, eq(vote.postId, row.id)));
			expect(row.comments).toBe(await db.$count(comment, eq(comment.postId, row.id)));
		}
	});

	it('shows a post nobody commented', async () => {
		const { posts } = await list('problems', { text: 'mini-map forgets' });
		expect(posts).toMatchObject([{ votes: 7, comments: 0 }]);
	});

	it('puts the newest first when asked', async () => {
		const ids = (await list('ideas', { sort: 'new' })).posts.map((row) => row.id);
		expect(ids).toEqual(ids.toSorted((a, b) => b - a));
	});

	it('shows only what is fixed when asked, with the number that goes with it', async () => {
		const { posts, total } = await list('problems', { sort: 'fixed' });
		expect(new Set(posts.map((row) => row.status))).toEqual(new Set(['fixed', 'released']));
		expect(total).toBe(posts.length);
	});

	it('gives the rows asked for, and how many there are', async () => {
		const { posts, total } = await list('problems', { rows: 20 });
		expect(posts).toHaveLength(20);
		expect(total).toBeGreaterThan(20);
	});

	it('leaves out what is not planned, unless someone searches for it', async () => {
		expect((await list('ideas')).posts.map((row) => row.status)).not.toContain('declined');
		expect((await list('ideas', { text: 'looked profile' })).posts).toMatchObject([
			{ status: 'declined' }
		]);
	});
});

describe('a search', () => {
	it('looks in the title and in the text, in any order and any case', async () => {
		const { posts } = await list('problems', { text: 'SECONDS thousand inventory' });
		expect(posts).toHaveLength(1);
	});

	it('takes % and _ as they are typed', async () => {
		expect((await list('problems', { text: '100%' })).total).toBe(1);
		expect((await list('problems', { text: '%%' })).total).toBe(0);
		expect((await list('problems', { text: '__' })).total).toBe(0);
	});

	it('takes quotes and backslashes as they are typed', async () => {
		expect((await list('problems', { text: `'; drop table post; --\\` })).total).toBe(0);
		expect((await list('problems')).total).toBeGreaterThan(0);
	});

	it('finds Japanese, where words have no spaces', async () => {
		expect((await list('problems', { text: '変換候補' })).total).toBe(1);
		expect(searchWords('a 夜 xy')).toEqual(['夜', 'xy']);
	});

	it.each([
		'telep',
		'teleport',
		'teleports',
		'Teleporting',
		'tp',
		'grey screens',
		'teleports relog'
	])('finds a word from a piece of it, or from another form: "%s"', async (text) => {
		const { posts } = await list('problems', { text });
		expect(posts.map((row) => row.title)).toContainEqual(
			expect.stringMatching(/^Teleport sometimes ends/)
		);
	});

	it('still wants every word', async () => {
		expect((await list('problems', { text: 'teleports zebra' })).total).toBe(0);
		expect((await list('problems', { text: 'gray screen' })).total).toBe(0);
	});

	it('takes the words that say little as they are typed', async () => {
		const { posts, asked } = await list('problems', { text: 'does not' });
		expect(asked).toBe(true);
		const all = await list('problems');
		expect(posts.length).toBeLessThan(all.total);
	});

	it.each(['a', '%', '"', '#', ' '])('shows the whole list for "%s" alone', async (text) => {
		const whole = await list('problems');
		expect(whole.asked).toBe(false);
		expect(await list('problems', { text })).toEqual(whole);
	});

	it('says when the other list has it', async () => {
		expect(await list('ideas', { text: 'grey screen' })).toMatchObject({
			total: 0,
			inOtherBoard: 1
		});
	});

	it('says when it exists but is not fixed yet', async () => {
		expect(await list('problems', { text: 'grey screen', sort: 'fixed' })).toMatchObject({
			total: 0,
			notFixedYet: 1
		});
	});
});

describe('a number', () => {
	const numberOf = async (title: string) => {
		const [found] = await db.select().from(post).where(eq(post.title, title));
		return found?.id ?? 0;
	};

	it('puts the post that has it first, then those that say it', async () => {
		const { posts } = await list('problems', { sort: 'new' });
		const newest = posts[0];
		const id = posts.findLast((row) => row.id > 9)?.id ?? 0;
		const rename = (title = '') =>
			db
				.update(post)
				.set({ title })
				.where(eq(post.id, newest?.id ?? 0));
		await rename(`It stops after ${String(id)} seconds`);
		const found = async (text: string) =>
			(await list('problems', { sort: 'new', text })).posts.map((row) => row.id);
		const typed = await found(String(id));
		expect(typed[0]).toBe(id);
		expect(typed).toContain(newest?.id);
		expect(await found(`#${String(id)}`)).toEqual([id]);
		expect(await found(`https://hub.example/problems/${String(id)}`)).toEqual([id]);
		await rename(newest?.title);
	});

	it('of an idea leads there from the problems', async () => {
		const [idea] = (await list('ideas')).posts;
		const text = `#${String(idea?.id)}`;
		expect(await list('problems', { text })).toMatchObject({ total: 0, inOtherBoard: 1 });
	});

	it('of a merged post finds the one that has its votes', async () => {
		const id = await numberOf('A saved outfit leaves one shoe behind');
		const { posts } = await list('problems', { text: `#${String(id)}` });
		expect(posts).toMatchObject([{ title: 'Loading a saved outfit leaves one shoe behind' }]);
	});

	it('of a post that waits, or that nobody has, finds nothing', async () => {
		const id = await numberOf('The sit button does nothing on my sofa');
		expect(id).toBeGreaterThan(0);
		for (const text of [`#${String(id)}`, '#999999999', '#99999999999999999999']) {
			expect(await list('problems', { text })).toMatchObject({ total: 0, inOtherBoard: 0 });
		}
	});
});

describe('one post', () => {
	it('is found in its own list only', async () => {
		const [first] = (await list('problems')).posts;
		const id = first?.id ?? 0;
		expect(await readPost(db, 'problems', id)).toMatchObject({ id, votes: first?.votes });
		expect(await readPost(db, 'ideas', id)).toBeUndefined();
	});

	it('is not found when nobody posted it', async () => {
		expect(await readPost(db, 'problems', 999_999_999)).toBeUndefined();
	});
});

describe('"Me too"', () => {
	it('counts once per person, shows as theirs only, and can be taken back', async () => {
		const people = await db
			.insert(person)
			.values([{ username: 'first' }, { username: 'second' }])
			.returning({ id: person.id });
		const [first = '', second = ''] = people.map((one) => one.id);
		const { posts } = await list('problems', { text: 'mini-map forgets' });
		const { id, votes } = posts[0] ?? { id: 0, votes: 0 };

		await setVote(db, 'problems', id, first, true);
		await setVote(db, 'problems', id, first, true);
		expect(await readPost(db, 'problems', id, first)).toMatchObject({
			votes: votes + 1,
			voted: true
		});
		expect(await readPost(db, 'problems', id, second)).toMatchObject({ voted: false });
		expect(await readPost(db, 'problems', id)).toMatchObject({ voted: false });
		const search = { text: 'mini-map forgets', sort: 'popular', rows: 20 } as const;
		expect((await readBoard(db, 'problems', search, first)).posts).toMatchObject([{ voted: true }]);

		await setVote(db, 'problems', id, first, false);
		expect(await readPost(db, 'problems', id, first)).toMatchObject({ votes, voted: false });
	});

	it('needs a post, in its own list', async () => {
		const [{ id: personId } = { id: '' }] = await db.select().from(person).limit(1);
		expect(await setVote(db, 'problems', 999_999_999, personId, true)).toBe(false);
		const idea = (await list('ideas')).posts[0]?.id ?? 0;
		expect(await setVote(db, 'problems', idea, personId, true)).toBe(false);
	});
});

describe('the star', () => {
	it('shines for who wrote the post or voted, unless they put it out', async () => {
		const people = await db
			.insert(person)
			.values([{ username: 'star.author' }, { username: 'star.reader' }])
			.returning({ id: person.id });
		const [author = '', reader = ''] = people.map((one) => one.id);
		const [made] = await db
			.insert(post)
			.values({ kind: 'idea', title: 'A star', body: 'A star.', authorId: author })
			.returning({ id: post.id });
		const id = made?.id ?? 0;
		const followed = async (viewer?: string) => (await readPost(db, 'ideas', id, viewer))?.followed;

		expect(await followed()).toBe(false);
		expect(await followed(author)).toBe(true);
		expect(await followed(reader)).toBe(false);

		await setFollow(db, 'ideas', id, reader, true);
		expect(await followed(reader)).toBe(true);
		await setFollow(db, 'ideas', id, reader, false);
		expect(await followed(reader)).toBe(false);
		await setFollow(db, 'ideas', id, author, false);
		expect(await followed(author)).toBe(false);

		// A vote asks to be told again, and taking it back leaves things as they were.
		await setVote(db, 'ideas', id, reader, true);
		expect(await followed(reader)).toBe(true);
		await setVote(db, 'ideas', id, reader, false);
		expect(await followed(reader)).toBe(false);
	});

	it('takes the same press twice', async () => {
		const [{ id: personId } = { id: '' }] = await db.select().from(person).limit(1);
		const id = (await list('ideas')).posts[0]?.id ?? 0;
		await Promise.all([1, 2, 3].map(() => setFollow(db, 'ideas', id, personId, true)));
		expect(await readPost(db, 'ideas', id, personId)).toMatchObject({ followed: true });
	});

	it('needs a post, in its own list', async () => {
		const [{ id: personId } = { id: '' }] = await db.select().from(person).limit(1);
		const idea = (await list('ideas')).posts[0]?.id ?? 0;
		expect(await setFollow(db, 'problems', idea, personId, true)).toBe(false);
	});
});

describe('the database', () => {
	it('refuses a version on a post that is not released', async () => {
		await expect(
			db.insert(post).values({ kind: 'idea', title: 'x', body: 'x', releasedIn: '1.0.0' })
		).rejects.toThrow();
	});
});
