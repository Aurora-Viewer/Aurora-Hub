import { and, asc, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { BroughtPost } from '../../import.ts';
import { MOST_BROUGHT_PICTURES } from '../../importing.ts';
import type { Database } from '../db/index.ts';
import { comment, picture, post } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { mergePosts } from '../moderation.ts';
import { bringPosts } from './bring.ts';
import { bringPicture, readPlaceOfPicture, type PlaceOfPicture } from './pictures.ts';
import { aComment, aPost, closeHub, drawPicture, newPerson, NOW, PROJECT } from './testing.ts';

let db: Database;
let founder: Awaited<ReturnType<typeof newPerson>>;
let drawn: Uint8Array;

const bring = async (one: BroughtPost) =>
	(await bringPosts(db, founder, { project: PROJECT, posts: [one] }, NOW))?.[0];
const placeOf = (at: Partial<PlaceOfPicture> & { number: number }): PlaceOfPicture => ({
	source: 'fider',
	comment: undefined,
	place: 0,
	...at
});
const send = (at: Partial<PlaceOfPicture> & { number: number }, file = drawn) =>
	bringPicture(db, placeOf(at), () => Promise.resolve(file));
const find = async (number: number) => {
	const [found] = await db
		.select({ id: post.id })
		.from(post)
		.where(and(eq(post.source, 'fider'), eq(post.sourceNumber, number)));
	return found!.id;
};
const picturesOf = async (number: number) =>
	db
		.select()
		.from(picture)
		.where(eq(picture.postId, await find(number)))
		.orderBy(asc(picture.place));

beforeAll(async () => {
	db = await openForTests();
	founder = await newPerson(db, 'founder');
	drawn = await drawPicture();
}, 60_000);
beforeEach(() => closeHub(db));

it('the hub says which ones it lacks, until each one came', async () => {
	const theirs = aComment({ pictures: ['c.webp'] });
	const one = aPost({ pictures: ['a.webp', 'b.webp'], comments: [aComment(), theirs] });
	const { number } = one;
	const inComment = { comment: theirs.number, place: 0 };
	expect(await bring(one)).toEqual({ is: 'new', lacks: [{ place: 0 }, { place: 1 }, inComment] });
	// In any order.
	expect(await send({ number, place: 1 })).toBe('added');
	expect(await bring(one)).toEqual({ is: 'same', lacks: [{ place: 0 }, inComment] });
	expect(await send({ number, place: 0 })).toBe('added');
	expect(await send({ number, ...inComment })).toBe('added');
	expect(await bring(one)).toEqual({ is: 'same', lacks: [] });
	expect((await picturesOf(number)).map(({ place }) => place)).toEqual([0, 1]);
});

it('one that is sent twice is there once, and its file is not even read', async () => {
	const { number } = aPost();
	await bring(aPost({ number, pictures: ['a.webp'] }));
	await send({ number });
	const read = vi.fn(() => Promise.resolve(drawn));
	expect(await bringPicture(db, placeOf({ number }), read)).toBe('there');
	expect(read).not.toHaveBeenCalled();
	// Two pages at the same time.
	await bring(aPost({ number, pictures: ['a.webp', 'b.webp'] }));
	const both = await Promise.all([send({ number, place: 1 }), send({ number, place: 1 })]);
	expect(both.toSorted()).toEqual(['added', 'there']);
	expect(await picturesOf(number)).toHaveLength(2);
});

it('each one is made again, like any other', async () => {
	const { number } = aPost();
	await bring(aPost({ number, pictures: ['a.jpg'] }));
	const taken = await sharp(drawn)
		.withExif({ IFD0: { Copyright: 'Someone' } })
		.jpeg()
		.toBuffer();
	expect(await send({ number }, new Uint8Array(taken))).toBe('added');
	const [made] = await picturesOf(number);
	const read = await sharp(made!.large).metadata();
	expect(read).toMatchObject({ format: 'webp', width: 6, height: 4 });
	expect(read.exif).toBeUndefined();
});

it('what is no picture is refused, and its place waits', async () => {
	const one = aPost({ pictures: ['a.webp'] });
	const { number } = one;
	await bring(one);
	expect(await send({ number }, new TextEncoder().encode('<svg/>'))).toBe('no-picture');
	const tooHeavy = () => Promise.resolve(undefined);
	expect(await bringPicture(db, placeOf({ number }), tooHeavy)).toBe('no-picture');
	expect(await bring(one)).toEqual({ is: 'same', lacks: [{ place: 0 }] });
});

it('those that the folder has no more go, unless someone changed the text here', async () => {
	for (const changed of [false, true]) {
		const one = aPost({ pictures: ['a.webp', 'b.webp'] });
		const { number } = one;
		await bring(one);
		await send({ number });
		await send({ number, place: 1 });
		if (changed) await db.update(post).set({ editedAt: NOW }).where(eq(post.sourceNumber, number));
		const answer = await bring({ ...one, pictures: ['a.webp'] });
		expect(answer).toEqual({ is: changed ? 'same' : 'changed', lacks: [] });
		expect(await picturesOf(number)).toHaveLength(changed ? 2 : 1);
	}
});

it('nothing goes on a comment that was removed, nor on a post that was merged', async () => {
	const theirs = aComment({ pictures: ['c.webp'] });
	const one = aPost({ pictures: ['a.webp'], comments: [theirs] });
	const other = aPost();
	await bring(one);
	await bring(other);
	await db.update(comment).set({ removedAt: NOW }).where(eq(comment.sourceNumber, theirs.number));
	await mergePosts(db, founder, await find(one.number), await find(other.number), NOW);
	expect(await bring(one)).toMatchObject({ lacks: [] });
	expect(await send({ number: one.number })).toBe('nowhere');
	expect(await send({ number: one.number, comment: theirs.number })).toBe('nowhere');
	expect(await send({ number: 999_999 })).toBe('nowhere');
});

it('none comes while the hub is open, even when it opened in the middle', async () => {
	const { number } = aPost();
	await bring(aPost({ number, pictures: ['a.webp'] }));
	const opens = async () => {
		await closeHub(db, false);
		return drawn;
	};
	expect(await bringPicture(db, placeOf({ number }), opens)).toBe('open');
	expect(await send({ number })).toBe('open');
	expect(await picturesOf(number)).toHaveLength(0);
});

it('its address says where it goes, and nothing odd', () => {
	const read = (text: string) => readPlaceOfPicture(new URLSearchParams(text));
	expect(read('source=github&number=12&place=0')).toEqual({
		source: 'github',
		number: 12,
		comment: undefined,
		place: 0
	});
	expect(read('source=github&number=12&comment=34&place=3')).toMatchObject({
		comment: 34,
		place: 3
	});
	expect(read('article=a-lantern&file=a.webp&cover=yes')).toEqual({
		slug: 'a-lantern',
		file: 'a.webp',
		cover: true
	});
	for (const text of [
		'',
		'source=elsewhere&number=12&place=0',
		'source=github&number=0&place=0',
		'source=github&number=1e3&place=0',
		'source=github&number=12',
		'source=github&number=12&place=-1',
		`source=github&number=12&place=${String(MOST_BROUGHT_PICTURES)}`,
		'source=github&number=12&place=0&comment=',
		'article=a-lantern'
	]) {
		expect(read(text)).toBeUndefined();
	}
});
