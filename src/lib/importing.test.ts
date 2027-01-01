import { describe, expect, it } from 'vitest';
import type { BroughtPost } from './import.ts';
import {
	cutInParts,
	ENTRIES_IN_A_PART,
	HEAVY_PART,
	LONGEST_BROUGHT,
	MOST_BROUGHT_PICTURES,
	POSTS_IN_A_PART,
	readArchivedEntry,
	readArchiveFile,
	readBrought,
	readBroughtArticle,
	readBroughtPost,
	readProject,
	withPictures
} from './importing.ts';
import { anEntry } from './server/import/testing-archive.ts';
import { aComment, anArticle, aPost, NOW, PROJECT } from './server/import/testing.ts';

/** What becomes of a post with something else in it. */
const read = (more: object) => readBroughtPost({ ...aPost(), ...more }, NOW);
const readOne = (more: object) => {
	const its = read(more);
	if ('refused' in its) throw new Error(its.refused);
	return its.read;
};

describe('a post', () => {
	it('is read as it is', () => {
		const one = aPost({
			status: 'planned',
			said: { at: '2026-11-01T10:00:00.000Z', text: 'Soon.' }
		});
		const whole = { ...one, account: 12, steps: '', viewer: '', why: '' };
		expect(readBroughtPost(whole, NOW)).toEqual({ read: whole });
	});

	it('can be longer than what the forms take', () => {
		expect(readOne({ body: 'x'.repeat(12_400) }).body).toHaveLength(12_400);
		expect(read({ body: 'x'.repeat(LONGEST_BROUGHT + 1) })).toEqual({ refused: 'long' });
		expect(read({ title: 'x'.repeat(257) })).toEqual({ refused: 'long' });
	});

	it('needs a reason when it is not planned', () => {
		const at = '2026-11-01T10:00:00.000Z';
		expect(read({ status: 'declined' })).toEqual({ refused: 'no-reason' });
		expect(read({ status: 'declined', said: { at, text: ' \n' } })).toEqual({
			refused: 'no-reason'
		});
		expect(readOne({ status: 'declined', said: { at, text: 'Too costly.' } }).status).toBe(
			'declined'
		);
	});

	it('has a date that can be', () => {
		for (const at of ['1999-01-01T00:00:00Z', '2031-01-01T00:00:00Z']) {
			expect(read({ at })).toEqual({ refused: 'date' });
		}
		for (const at of ['yesterday', '2026-10-05', 12, '2026-13-45T00:00:00Z']) {
			expect(read({ at })).toEqual({ refused: 'unreadable' });
		}
	});

	it('has only what the hub knows', () => {
		const odd = [
			{ status: 'open' },
			{ kind: 'question' },
			{ source: 'elsewhere' },
			{ number: 0 },
			{ number: 1.5 },
			{ number: '12' },
			{ number: 1_000_000_000 },
			{ votes: -1 },
			{ team: 'yes' },
			{ title: ' ' },
			{ title: undefined },
			{ body: null },
			{ comments: {} },
			{ said: 'Soon.' },
			{ account: -4 }
		];
		for (const more of odd) expect(read(more)).toEqual({ refused: 'unreadable' });
		for (const given of [null, 'a post', [], 4]) {
			expect(readBroughtPost(given, NOW)).toEqual({ refused: 'unreadable' });
		}
	});

	it('has no invisible character that it should not have', () => {
		const { title, body } = readOne({ title: 'A\u0007B\u0000\nC', body: 'one\r\ntwo\u0007\ud83d' });
		expect([title, body]).toEqual(['AB C', 'one\ntwo\ufffd']);
	});

	it('never says the place where someone was', () => {
		const viewer = readOne({
			viewer: 'Aurora 0.9\nRegion: Made-Up'
		}).viewer;
		expect(viewer).toBe('Aurora 0.9');
	});

	it('has a few dozen pictures at most, by their name only', () => {
		const some = (count: number) =>
			Array.from({ length: count }, (_, one) => `a-${String(one)}.webp`);
		expect(readOne({ pictures: some(12) }).pictures).toHaveLength(12);
		expect(read({ pictures: some(MOST_BROUGHT_PICTURES + 1) })).toEqual({ refused: 'pictures' });
		for (const name of ['../secret.png', 'a/b.png', 'a.svg', '.png', 4]) {
			expect(read({ pictures: [name] })).toEqual({ refused: 'unreadable' });
		}
	});

	it('has comments that say or show something, each with a number of its own', () => {
		const only = aComment({ body: '', pictures: ['a.png'] });
		expect(readOne({ comments: [only] }).comments).toEqual([only]);
		expect(read({ comments: [aComment({ body: '' })] })).toEqual({ refused: 'unreadable' });
		const twice = [aComment({ number: 7 }), aComment({ number: 7 })];
		expect(read({ comments: twice })).toEqual({ refused: 'unreadable' });
	});
});

describe('an article', () => {
	const article = (more: object) => readBroughtArticle({ ...anArticle(), ...more }, NOW);
	const [english] = anArticle().texts;

	it('is read as it is', () => {
		const one = anArticle();
		expect(readBroughtArticle(one, NOW)).toEqual({ read: one });
	});

	it('is in English, once in each language, and shows only what comes with it', () => {
		const odd = [
			{ slug: 'Not An Address' },
			{ slug: '' },
			{ kind: 'poem' },
			{ free: undefined },
			{ texts: [] },
			{ texts: [{ ...english, language: 'fr' }] },
			{ texts: [english, english] },
			{ texts: [{ ...english, language: 'de' }] },
			{ texts: [{ ...english, title: '' }] },
			{ pictures: [] },
			{ cover: { file: '../cover.png', says: '' } }
		];
		for (const more of odd) expect(article(more)).toEqual({ refused: 'unreadable' });
	});

	it('has as many pictures as an article of the hub, its cover with them', () => {
		const pictures = (count: number) => [
			'blog-lamp.webp',
			...Array.from({ length: count - 1 }, (_, one) => `a-${String(one)}.webp`)
		];
		expect(article({ pictures: pictures(40), cover: undefined })).toHaveProperty('read');
		expect(article({ pictures: pictures(40) })).toEqual({ refused: 'pictures' });
	});

	it('gets the number of each picture where its file was', () => {
		const body = '![A \\[lit\\] lamp](picture:a.webp)\n\nSee (picture:a.webp).';
		expect(withPictures(body, () => 'number')).toBe(
			'![A \\[lit\\] lamp](picture:number)\n\nSee (picture:a.webp).'
		);
	});
});

describe('a folder', () => {
	it('says what can come, and what cannot', () => {
		const good = aPost();
		const bad = aPost({ source: 'github', status: 'declined' });
		const text = JSON.stringify({
			project: PROJECT,
			posts: [good, bad, 'nothing'],
			articles: [{ ...anArticle({ slug: 'a-lantern' }), kind: 'poem' }]
		});
		expect(readBrought(text, NOW)).toMatchObject({
			project: PROJECT,
			posts: [{ number: good.number }],
			articles: [],
			refused: [
				{ source: 'github', number: bad.number, why: 'no-reason' },
				{ why: 'unreadable' },
				{ slug: 'a-lantern', why: 'unreadable' }
			]
		});
	});

	it('can have no article', () => {
		const text = JSON.stringify({ project: PROJECT, posts: [] });
		expect(readBrought(text, NOW)).toMatchObject({ articles: [], refused: [] });
	});

	it('is something else without a project and posts', () => {
		for (const text of ['', 'null', '[]', '{}', '{"project":"a b","posts":[]}', '{"posts":[]}']) {
			expect(readBrought(text, NOW)).toBeUndefined();
		}
		expect(readProject('Aurora-Viewer/../secret')).toBeUndefined();
	});
});

describe('an entry of the archive', () => {
	const entry = (more: object) => readArchivedEntry({ ...anEntry(92_001, 'Fold'), ...more }, NOW);

	it('is read as it is', () => {
		const one = anEntry(92_001, 'Fold the sails', {
			body: 'Both of **them**.',
			column: 'check',
			priority: 'urgent',
			labels: ['ui', 'Code audit 2026-12-15'],
			epic: '1.0 Sails',
			links: [7, 9],
			comments: [{ at: '2026-10-06T09:00:00.000Z', body: 'One is folded.' }]
		});
		expect(readArchivedEntry(one, NOW)).toEqual({ read: one });
	});

	it('is refused when it is something else', () => {
		for (const more of [
			{ number: 0 },
			{ number: '92001' },
			{ title: ' ' },
			{ body: undefined },
			{ column: 'done' },
			{ priority: 'huge' },
			{ labels: 'ui' },
			{ labels: [''] },
			{ epic: '' },
			{ links: [0] },
			{ links: ['7'] },
			{ comments: [{ at: '2026-10-06T09:00:00.000Z', body: '' }] },
			{ comments: [{ body: 'When?' }] },
			{ at: 'yesterday' }
		]) {
			expect(entry(more), JSON.stringify(more)).toEqual({ refused: 'unreadable' });
		}
		for (const given of [null, 'x', [], 7]) {
			expect(readArchivedEntry(given, NOW)).toEqual({ refused: 'unreadable' });
		}
		expect(entry({ body: 'a'.repeat(LONGEST_BROUGHT + 1) })).toEqual({ refused: 'long' });
		expect(entry({ title: 'a'.repeat(257) })).toEqual({ refused: 'long' });
		expect(entry({ at: '2126-10-05T12:00:00.000Z' })).toEqual({ refused: 'date' });
	});

	it('has each link once, and never itself', () => {
		expect(entry({ links: [7, 9, 7, 92_001] })).toMatchObject({ read: { links: [7, 9] } });
	});

	it('never brings what it should not have, like a name', () => {
		const its = entry({ assignee: 'ada.stone' });
		expect(JSON.stringify(its)).not.toContain('ada.stone');
	});
});

describe('the file of the archive', () => {
	it('says what can come, and the numbers of the rest', () => {
		const good = anEntry(92_001, 'Fold the sails');
		const text = JSON.stringify({
			entries: [good, { number: 92_002 }, 'x', { ...good, title: '' }]
		});
		expect(readArchiveFile(text, NOW)).toEqual({
			entries: [good],
			refused: [
				{ number: 92_002, why: 'unreadable' },
				{ why: 'unreadable' },
				{ number: 92_001, why: 'unreadable' }
			]
		});
	});

	it('has each number once', () => {
		const good = anEntry(92_001, 'Fold the sails');
		const text = JSON.stringify({ entries: [good, { ...good, title: 'Again' }] });
		expect(readArchiveFile(text, NOW)?.entries).toEqual([good]);
	});

	it('is something else without entries', () => {
		for (const text of ['', 'null', '[]', '{}', '{"posts":[]}', '{"entries":{}}']) {
			expect(readArchiveFile(text, NOW), text).toBeUndefined();
		}
	});
});

describe('the parts', () => {
	it('can have another number of things each', () => {
		const all = Array.from({ length: ENTRIES_IN_A_PART + 1 }, (_, turn) => anEntry(turn + 1, 'x'));
		expect(cutInParts(all, ENTRIES_IN_A_PART).map((part) => part.length)).toEqual([
			ENTRIES_IN_A_PART,
			1
		]);
	});

	const sizes = (posts: BroughtPost[]) => cutInParts(posts).map((part) => part.length);

	it('have so many posts each', () => {
		const posts = Array.from({ length: POSTS_IN_A_PART * 2 + 3 }, () => aPost());
		expect(sizes(posts)).toEqual([POSTS_IN_A_PART, POSTS_IN_A_PART, 3]);
		expect(cutInParts(posts).flat()).toEqual(posts);
	});

	it('are never heavy, unless one post is', () => {
		const heavy = () => aPost({ body: 'x'.repeat(HEAVY_PART * 0.6) });
		const huge = aPost({ body: 'x'.repeat(HEAVY_PART * 2) });
		expect(sizes([heavy(), heavy(), aPost(), huge, aPost()])).toEqual([1, 2, 1, 1]);
		expect(sizes([])).toEqual([]);
	});
});
