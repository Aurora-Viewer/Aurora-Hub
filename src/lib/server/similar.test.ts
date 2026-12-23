import { eq, inArray } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Database } from './db/index.ts';
import { person, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { findClosest, findSimilar } from './similar.ts';
import { wordsToKeep } from './words.ts';

let db: Database;

beforeAll(async () => {
	db = await openForTests();
}, 60_000);

const problem = (title: string, text?: string) =>
	findSimilar(db, { kind: 'problem', title, ...(text ? { text } : {}) });

describe('posts that say the same thing', () => {
	it.each([
		['Inventory freezes when I open a folder', /^Inventory window freezes/],
		['Grey screen after teleporting', /^Teleport sometimes ends/],
		['Hair flickering', /^Mesh hair flickers/],
		['日本語入力で候補が見えない', /候補/]
	])('are found from the title "%s"', async (title, expected) => {
		const [first] = await problem(title);
		expect(first?.title).toMatch(expected);
		expect(first?.very).toBe(true);
	});

	it('come with the words both have, as they were typed', async () => {
		const [first] = await problem('GREY screen after teleporting');
		expect(first?.shared.toSorted()).toEqual(['grey', 'screen', 'teleporting']);
	});

	it('are found from the text, when the title says little', async () => {
		const [first] = await problem(
			'My viewer is stuck',
			'When I open a **big folder** of the inventory, the window freezes for some seconds.'
		);
		expect(first).toMatchObject({ very: true });
		expect(first?.title).toMatch(/^Inventory window freezes/);
	});

	it('are only maybe related when few words are the same', async () => {
		const found = await problem('Inventory lag');
		expect(found.map((one) => one.very)).toEqual([false]);
	});

	it('are none for something new', async () => {
		expect(await problem('My avatar is a cloud')).toEqual([]);
		expect(await problem('')).toEqual([]);
		expect(await problem('the and of')).toEqual([]);
	});

	it('can be in the other list', async () => {
		const [first] = await problem('Outfit thumbnails in the appearance window');
		expect(first).toMatchObject({ kind: 'idea', very: true });
	});

	it('leave when the person says theirs is different', async () => {
		const [first] = await problem('Hair flickering');
		const found = await findSimilar(db, {
			kind: 'problem',
			title: 'Hair flickering',
			not: [first?.id ?? 0]
		});
		expect(found.map((one) => one.id)).not.toContain(first?.id);
	});

	it('are found even when not planned, and show who already voted', async () => {
		const [first] = await problem('Typing in chat moves my avatar');
		expect(first).toMatchObject({ status: 'declined', voted: false });
	});

	it('take odd characters as they are', async () => {
		expect(await problem(`'); drop table post; -- {"\\`)).toEqual([]);
		expect(await problem('{NULL} "a,b" \\ inventory')).not.toEqual([]);
	});
});

describe('what comes near a search', () => {
	const titles = async (text: string, kind: 'problem' | 'idea' = 'problem') =>
		(await findClosest(db, kind, text)).map((row) => row.title);

	it('is what shares the most words, without those nobody wrote', async () => {
		expect((await titles('gray screen'))[0]).toMatch(/^Teleport sometimes ends on a grey screen/);
		expect((await titles('inventry freezing'))[0]).toMatch(/^Inventory window freezes/);
	});

	it('is of the same list, and four at most', async () => {
		const found = await findClosest(db, 'idea', 'window camera chat zebra');
		expect(found.length).toBeGreaterThan(0);
		expect(found.length).toBeLessThanOrEqual(4);
		expect(new Set(found.map((row) => row.kind))).toEqual(new Set(['idea']));
	});

	it('is nothing when no word is known', async () => {
		expect(await titles('inventry')).toEqual([]);
		expect(await titles('the and of')).toEqual([]);
		expect(await titles('%% "')).toEqual([]);
	});

	it('is still there among hundreds of posts', async () => {
		const many = Array.from({ length: 500 }, (_, index) => {
			const title = `Thing ${String(index)} ${index % 25 === 0 ? 'on my screen' : 'of the world'}`;
			return { kind: 'problem' as const, title, body: 'x', ...wordsToKeep(title, 'x') };
		});
		const added = await db.insert(post).values(many).returning({ id: post.id });
		const found = await titles('gray screen');
		expect(found).toHaveLength(4);
		// They share as much: the one most people have comes first.
		expect(found[0]).toMatch(/^Teleport sometimes ends on a grey screen/);
		await db.delete(post).where(
			inArray(
				post.id,
				added.map((row) => row.id)
			)
		);
	});
});

it('a post without its words, from before, is not found and breaks nothing', async () => {
	const [someone] = await db
		.insert(person)
		.values({ username: 'old.timer' })
		.returning({ id: person.id });
	const [old] = await db
		.insert(post)
		.values({ kind: 'problem', title: 'Zebra stripes', body: 'x', authorId: someone?.id })
		.returning({ id: post.id });
	expect(await problem('Zebra stripes')).toEqual([]);
	await db.delete(post).where(eq(post.id, old?.id ?? 0));
});
