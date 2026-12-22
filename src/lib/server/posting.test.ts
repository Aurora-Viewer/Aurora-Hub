import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { LONGEST_BODY } from '../board.ts';
import { en } from '../i18n/en.ts';
import { plainText } from '../writing/written.ts';
import { readPost } from './board.ts';
import { readComments } from './comments.ts';
import type { Database } from './db/index.ts';
import { person, picture } from './db/schema.ts';
import { openForTests } from './db/testing.ts';
import { addPost, joinPost, readDetails } from './posting.ts';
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
});
