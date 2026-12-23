import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { LONGEST_BODY } from '../board.ts';
import { en } from '../i18n/en.ts';
import { plainText } from '../writing/written.ts';
import { readPost } from './board.ts';
import { readComments } from './comments.ts';
import type { Database } from './db/index.ts';
import { aiLook, lookAlike, person, picture, post } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { addPost, correctPost, joinPost, readCorrectable, readDetails } from './posting.ts';
import { findSimilar } from './similar.ts';

const sent = (fields: Record<string, string>) => {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) form.append(name, value);
	return form;
};
const file = new Uint8Array([1, 2, 3]);
const drawn = { adult: true, width: 2, height: 1, large: file, small: file, blurred: file };

describe('what someone types', () => {
	it('is read for its kind only', () => {
		const all = { body: ' It froze. ', steps: '1. a', viewer: 'Region: x\n0.9.16', why: 'z' };
		expect(readDetails(sent(all), 'problem')).toEqual({
			body: 'It froze.',
			steps: '1. a',
			viewer: '0.9.16',
			why: ''
		});
		expect(readDetails(sent(all), 'idea')).toMatchObject({ steps: '', viewer: '', why: 'z' });
	});

	it('is refused when it says nothing, or too much', () => {
		expect(readDetails(sent({ body: ' \u200b ' }), 'idea')).toEqual({
			field: 'body',
			why: 'empty'
		});
		const long = 'x'.repeat(LONGEST_BODY + 1);
		expect(readDetails(sent({ body: long }), 'idea')).toEqual({ field: 'body', why: 'long' });
		expect(readDetails(sent({ body: 'x', why: long }), 'idea')).toEqual({
			field: 'why',
			why: 'long'
		});
	});
});

describe('posting', () => {
	let db: Database;
	let someone: string;
	beforeAll(async () => {
		db = await openForTests();
		const [added] = await db
			.insert(person)
			.values({ username: 'someone' })
			.returning({ id: person.id });
		someone = added?.id ?? '';
	}, 60_000);

	it('keeps everything, counts the vote of its author, and is found again', async () => {
		const id = await addPost(
			db,
			someone,
			{
				kind: 'problem',
				title: 'Gestures play twice',
				body: 'The **clap** starts again.',
				steps: '1. Clap',
				viewer: '0.9.16',
				why: ''
			},
			[drawn]
		);
		const read = await readPost(db, 'problems', id, someone);
		expect(read).toMatchObject({
			title: 'Gestures play twice',
			status: 'new',
			author: 'someone',
			viewer: '0.9.16',
			why: [],
			votes: 1,
			voted: true,
			followed: true,
			pictures: [{ adult: true, width: 2, height: 1 }]
		});
		expect(read?.steps).toMatchObject([{ kind: 'list' }]);
		expect(JSON.stringify(read)).not.toContain('blurred');
		const [found] = await findSimilar(db, { kind: 'problem', title: 'A gesture plays twice' });
		expect(found).toMatchObject({ id, very: true });
	});

	it('can become a vote and a comment on a post that says the same', async () => {
		const id = await addPost(
			db,
			someone,
			{ kind: 'problem', title: 'Birds', body: 'x', steps: '', viewer: '', why: '' },
			[]
		);
		const [other] = await db
			.insert(person)
			.values({ username: 'another' })
			.returning({ id: person.id });
		const details = { body: 'Same.', steps: 'Look up', viewer: 'Aurora_Viewer 0.9.16', why: '' };
		const join = (board: 'problems' | 'ideas') =>
			joinPost(db, board, id, other?.id ?? '', details, [drawn], en);
		expect(await join('ideas')).toBe(false);
		expect(await join('problems')).toBe(true);
		expect(await readPost(db, 'problems', id, other?.id)).toMatchObject({ votes: 2, voted: true });
		const [comment] = (await readComments(db, id, 10, other?.id)).rows;
		expect(comment?.pictures).toHaveLength(1);
		expect(plainText(comment?.typed ?? '')).toBe(
			`Same. ${en.post.steps} Look up ${en.post.viewer} Aurora_Viewer 0.9.16`
		);
		expect(await db.$count(picture, eq(picture.commentId, comment?.id ?? 0))).toBe(1);
	});

	describe('and changing it afterwards', () => {
		const now = new Date('2026-06-15T12:00:00Z');
		const nothing = { added: [], kept: [] };
		const same = {
			title: 'Kites fall at midnight',
			body: 'They fall.',
			steps: 'Look up',
			viewer: '0.9.16',
			why: ''
		};
		const first = { kind: 'problem' as const, ...same };
		const add = (held = false) => addPost(db, someone, first, [drawn], { held });
		const read = (id: number) => readPost(db, 'problems', id, someone);

		it('is for its author, who gets what they typed', async () => {
			const id = await add();
			expect(await readCorrectable(db, 'problems', id, someone)).toMatchObject({
				...same,
				pictures: [{ adult: true }]
			});
			expect(await readCorrectable(db, 'ideas', id, someone)).toBeUndefined();
			const [other] = await db
				.insert(person)
				.values({ username: 'not.theirs', role: 'founder' })
				.returning({ id: person.id });
			expect(await readCorrectable(db, 'problems', id, other!.id)).toBeUndefined();
			const theirs = { ...same, title: 'Mine now' };
			expect(await correctPost(db, 'problems', id, other!.id, theirs, nothing)).toBe(false);
			expect(await read(id)).toMatchObject({ title: first.title, edited: false });
		});

		it('says that it was edited, and finds it by its new words only', async () => {
			const id = await add();
			const [before] = (await read(id))!.pictures;
			const better = { ...same, title: 'Lanterns sink', body: 'They **sink**.', steps: '' };
			const pictures = { added: [], kept: [{ id: before!.id, adult: false }] };
			expect(await correctPost(db, 'problems', id, someone, better, pictures, now)).toBe(true);
			expect(await read(id)).toMatchObject({
				title: 'Lanterns sink',
				edited: true,
				steps: [],
				viewer: '0.9.16',
				votes: 1,
				pictures: [{ id: before!.id, adult: false }]
			});
			const find = async (title: string) =>
				(await findSimilar(db, { kind: 'problem', title })).some((one) => one.id === id);
			expect(await find('A lantern sinks')).toBe(true);
			expect(await find('A kite falls at midnight')).toBe(false);
		});

		it('is no change when nothing is different', async () => {
			const id = await add();
			const [drawing] = (await read(id))!.pictures;
			const kept = [{ id: drawing!.id, adult: true }];
			expect(await correctPost(db, 'problems', id, someone, same, { added: [], kept })).toBe(true);
			expect(await read(id)).toMatchObject({ edited: false });
			expect(await correctPost(db, 'problems', id, someone, same, nothing)).toBe(true);
			expect(await read(id)).toMatchObject({ edited: true, pictures: [] });
		});

		it('is over once the team started on it, or hid it, and not while it waits', async () => {
			const id = await add(true);
			const better = { ...same, body: 'They fall, one by one.' };
			const change = () => correctPost(db, 'problems', id, someone, better, nothing);
			expect(await change()).toBe(true);
			for (const set of [
				{ status: 'review' as const, hidden: null },
				{ status: 'declined' as const, hidden: null },
				{ status: 'new' as const, hidden: 'rejected' as const },
				{ status: 'new' as const, hidden: 'merged' as const }
			]) {
				await db.update(post).set(set).where(eq(post.id, id));
				expect(await readCorrectable(db, 'problems', id, someone)).toBeUndefined();
				expect(await change()).toBe(false);
			}
		});

		it('looks again for the ones that say the same, and forgets those of before', async () => {
			const twin = await add();
			const id = await add();
			const pairs = () => db.select().from(lookAlike).where(eq(lookAlike.postId, id));
			expect((await pairs()).map((one) => one.otherId)).toContain(twin);
			await db.insert(aiLook).values({ postId: id, lookedAt: now, title: 'In English' });

			// The computer it was seen on says nothing new.
			const kept = (await read(id))!.pictures;
			const elsewhere = { ...same, viewer: '0.9.17' };
			await correctPost(db, 'problems', id, someone, elsewhere, { added: [], kept });
			expect(await db.$count(aiLook, eq(aiLook.postId, id))).toBe(1);

			const other = { ...same, title: 'Violins hum', body: 'All day.', steps: '' };
			await correctPost(db, 'problems', id, someone, other, { added: [], kept });
			expect((await pairs()).map((one) => one.otherId)).not.toContain(twin);
			expect(await db.$count(aiLook, eq(aiLook.postId, id))).toBe(0);
			await correctPost(db, 'problems', id, someone, same, { added: [], kept });
			const found = (await pairs()).map((one) => one.otherId);
			expect(found).toContain(twin);
			expect(found).not.toContain(id);
		});
	});
});
