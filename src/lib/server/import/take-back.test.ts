import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import type { BroughtPost } from '../../import.ts';
import { WORK } from '../../work.ts';
import { readActivity } from '../activity.ts';
import { setFollow, setVote } from '../board.ts';
import { giveBackWritten } from '../brought.ts';
import { addComment } from '../comments.ts';
import type { Database } from '../db/index.ts';
import { blogPost, change, comment, issue, picture, post, postStep, work } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { setPostHidden } from '../hiding.ts';
import { mergePosts } from '../moderation.ts';
import { moveTo } from '../steps.ts';
import { bringArticle } from './articles.ts';
import { bringPosts } from './bring.ts';
import { bringPicture } from './pictures.ts';
import { countBrought, takeBack } from './take-back.ts';
import {
	aComment,
	anArticle,
	aPost,
	closeHub,
	drawPicture,
	newPerson,
	NOW,
	PROJECT
} from './testing.ts';

let db: Database;
let founder: Awaited<ReturnType<typeof newPerson>>;
let resident: Awaited<ReturnType<typeof newPerson>>;
let madeHere: number;

const bring = (posts: BroughtPost[]) => bringPosts(db, founder, { project: PROJECT, posts }, NOW);
const find = async ({ source, number }: BroughtPost) => {
	const [found] = await db
		.select({ id: post.id })
		.from(post)
		.where(and(eq(post.source, source), eq(post.sourceNumber, number)));
	return found?.id;
};
const countAll = () =>
	Promise.all([comment, picture, postStep, issue].map((table) => db.$count(table)));

beforeAll(async () => {
	db = await openForTests();
	founder = await newPerson(db, 'founder');
	resident = await newPerson(db);
	madeHere = await db.$count(post, isNull(post.source));
}, 60_000);
beforeEach(async () => {
	await closeHub(db);
	await db.delete(post).where(isNotNull(post.source));
	await db.delete(change);
});

it('removes the imported posts with everything on them, and nothing else', async () => {
	const one = aPost({ status: 'planned', pictures: ['a.webp'], comments: [aComment()] });
	const linked = aPost({ source: 'github', kind: 'problem' });
	const before = await countAll();
	await bring([one, linked]);
	const at = { source: 'fider', number: one.number, comment: undefined, place: 0 } as const;
	expect(await bringPicture(db, at, drawPicture)).toBe('added');
	// What GitHub says by itself is nobody's work here.
	const postId = (await find(linked))!;
	await db.insert(issue).values({ postId, project: PROJECT, number: linked.number, made: false });
	await db.insert(postStep).values({ postId, status: 'review', byGitHub: true });

	expect(await countBrought(db)).toEqual({ left: 2, stay: 0 });
	expect(await takeBack(db, founder, NOW)).toEqual({ gone: 2, left: 0, stay: 0 });
	expect(await db.$count(post)).toBe(madeHere);
	expect(await countAll()).toEqual(before);
	expect(await bring([one])).toMatchObject([{ is: 'new' }]);
});

it('leaves those on which someone of the hub did something', async () => {
	const giveBack = (account: number) =>
		db.transaction((step) => giveBackWritten(step, resident.id, account, NOW));
	/** What someone can do, each on a post of its own. */
	const things: ((id: number, one: BroughtPost) => Promise<unknown>)[] = [
		(id) => setVote(db, 'ideas', id, resident.id, true),
		(id) => setFollow(db, 'ideas', id, resident.id, true),
		(id) => addComment(db, 'ideas', id, resident.id, 'Me too.'),
		(id) => moveTo(db, 'ideas', id, founder, { from: 'new', to: 'planned', why: '' }),
		(id) => setPostHidden(db, founder, 'ideas', id, true),
		// They wrote it there, or a comment on it, and got it back.
		(id) =>
			db
				.update(post)
				.set({ sourceAccount: 71 })
				.where(eq(post.id, id))
				.then(() => giveBack(71)),
		(id) =>
			db
				.update(comment)
				.set({ sourceAccount: 72 })
				.where(eq(comment.postId, id))
				.then(() => giveBack(72)),
		(id) => db.update(post).set({ editedAt: NOW }).where(eq(post.id, id)),
		(id) => db.update(comment).set({ removedAt: NOW }).where(eq(comment.postId, id)),
		(id) => db.insert(work).values({ postId: id, what: WORK[0], personId: founder.id }),
		(id, { number }) =>
			db.insert(issue).values({ postId: id, project: PROJECT, number, made: true })
	];
	const posts = things.map(() => aPost({ comments: [aComment()] }));
	const alone = aPost();
	await bring([...posts, alone]);
	for (const [turn, one] of posts.entries()) await things[turn]!((await find(one))!, one);

	expect(await countBrought(db)).toEqual({ left: 1, stay: things.length });
	expect(await takeBack(db, founder, NOW)).toEqual({ gone: 1, left: 0, stay: things.length });
	for (const one of posts) expect(await find(one)).toBeDefined();
	expect(await find(alone)).toBeUndefined();
});

it('leaves both posts of a merge', async () => {
	const [goes, stays] = [aPost(), aPost()];
	await bring([goes, stays]);
	await mergePosts(db, founder, (await find(goes))!, (await find(stays))!, NOW);
	expect(await countBrought(db)).toEqual({ left: 0, stay: 2 });
});

it('goes in parts, and is one line in the log', async () => {
	await bring(Array.from({ length: 5 }, () => aPost()));
	const { rows: before } = await readActivity(db, 1);
	const part = () => takeBack(db, founder, NOW, 2);
	expect(await part()).toEqual({ gone: 2, left: 3, stay: 0 });
	expect(await part()).toEqual({ gone: 2, left: 1, stay: 0 });
	expect(await part()).toEqual({ gone: 1, left: 0, stay: 0 });
	expect(await part()).toEqual({ gone: 0, left: 0, stay: 0 });
	const { rows } = await readActivity(db, 2);
	expect(before).toMatchObject([{ deed: { is: 'import', did: 'brought', count: 5 } }]);
	expect(rows).toMatchObject([
		{ deed: { is: 'import', did: 'taken-back', count: 5 } },
		{ key: before[0]?.key }
	]);
});

it('does not touch the articles', async () => {
	const one = anArticle();
	await bringArticle(db, founder, one, NOW);
	await takeBack(db, founder, NOW);
	expect(await db.$count(blogPost, eq(blogPost.slug, one.slug))).toBe(1);
});

it('does nothing on an open hub', async () => {
	const one = aPost();
	await bring([one]);
	await closeHub(db, false);
	expect(await takeBack(db, founder, NOW)).toBeUndefined();
	expect(await find(one)).toBeDefined();
});
