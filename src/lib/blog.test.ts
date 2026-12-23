import { describe, expect, it } from 'vitest';
import {
	lengthOf,
	readBlogSearch,
	readTags,
	slugFor,
	slugOf,
	stateOf,
	writeBlogSearch
} from './blog.ts';

describe('the address of a post', () => {
	it('is made from its day and its title', () => {
		expect(slugFor('2027-01-08', 'Aurora 0.9.16')).toBe('2027-01-08-aurora-0-9-16');
		expect(slugOf('Café & “crème”, it’s an İdea!')).toBe('cafe-creme-its-an-idea');
	});

	it('never holds anything else than letters without accents, digits and dashes', () => {
		for (const typed of ['../../etc', '?a=b#c', '<script>', 'a/b\\c', '  -a--b-  '])
			expect(slugOf(typed)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
		// A title in Japanese leaves the day alone.
		expect(slugFor('2027-01-08', '新しい空')).toBe('2027-01-08');
		expect(slugOf('…')).toBe('');
	});

	it('stops between two words', () => {
		const slug = slugFor('2027-01-08', 'word '.repeat(40));
		expect(slug.length).toBeLessThanOrEqual(80);
		expect(slug).toMatch(/-word$/);
		expect(slugOf('a'.repeat(200))).toBe('');
	});
});

it('is published by itself once its time has come', () => {
	const now = new Date('2027-01-08T17:00:00Z');
	expect(stateOf(null, now)).toBe('draft');
	expect(stateOf(new Date('2027-01-08T17:00:01Z'), now)).toBe('scheduled');
	expect(stateOf(now, now)).toBe('published');
});

it('reads tags one by one or with commas, each once, five at most', () => {
	expect(readTags(['release, Photo  mode', '#weather', 'RELEASE', ' ', '空、海'])).toEqual([
		'release',
		'Photo mode',
		'weather',
		'空',
		'海'
	]);
	expect(readTags(['a,b,c,d,e,f'])).toHaveLength(5);
	expect(readTags(['x'.repeat(50)])[0]).toHaveLength(30);
});

it('counts the words that are read, and characters in Japanese', () => {
	expect(
		lengthOf('## A **short** text\n\n- [with](https://example.com/a) a link', 'en').count
	).toBe(6);
	expect(lengthOf('![A hill](picture:1)\n\nOne', 'en').count).toBe(1);
	expect(lengthOf('空がきれいです。', 'ja').count).toBe(7);
	expect(lengthOf('', 'en')).toEqual({ count: 0, minutes: 1 });
	expect(lengthOf('word '.repeat(600), 'en').minutes).toBe(3);
});

describe('the address of the list', () => {
	const read = (text: string) => readBlogSearch(new URLSearchParams(text));

	it('says what is looked for', () => {
		const search = { text: 'sky', state: 'draft', rows: 40 } as const;
		expect(read(writeBlogSearch(search))).toEqual(search);
	});

	it('leaves out what is odd in it', () => {
		expect(read('state=burnt&rows=many')).toEqual({ text: '', state: undefined, rows: 20 });
		expect(writeBlogSearch({ text: '', rows: 20 })).toBe('');
	});
});
