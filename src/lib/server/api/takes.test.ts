import { describe, expect, it } from 'vitest';
import { Refused } from './refused.ts';
import { readTaken, readWords, schemaOfAll } from './takes.ts';

const takes = {
	post: { is: 'number', needed: true, about: 'Which one.' },
	text: { is: 'text', most: 10, needed: true, about: 'What to say.' },
	kind: { is: 'choice', of: ['problem', 'idea'], about: 'What it is.' },
	question: { is: 'yes-no', about: 'Ask.' },
	labels: { is: 'texts', most: 2, about: 'Some names.' },
	parent: { is: 'number', none: true, about: 'Or 0.' },
	related: { is: 'numbers', most: 20, about: 'Some others.' }
} as const;

const why = (given: unknown) => {
	try {
		readTaken(takes, given);
	} catch (reason) {
		if (reason instanceof Refused) return `${String(reason.status)} ${reason.message}`;
		throw reason;
	}
	return 'fine';
};

describe('what a tool takes', () => {
	it('is read, and what is left out is nothing', () => {
		expect(
			readTaken(takes, { post: 3, text: ' hi\u0000 ', labels: ['ui', 'ui', ' '], parent: 0 })
		).toEqual({
			post: 3,
			text: 'hi',
			labels: ['ui'],
			parent: 0
		});
		expect(readTaken(takes, { post: 3, text: 'hi', kind: null }).kind).toBeUndefined();
		expect(readTaken(takes, { post: 3, text: 'hi', related: [3, 3, 5] }).related).toEqual([3, 5]);
		expect(readTaken(takes, { post: 3, text: 'hi', related: [] }).related).toEqual([]);
	});

	it('says what is wrong, in plain words', () => {
		const fine = { post: 3, text: 'hi' };
		expect(why([fine])).toBe('400 What you send is an object, with a name for each value.');
		expect(why({ text: 'hi' })).toBe('400 "post" is missing.');
		for (const post of [0, 1.5, '3', 2 ** 31]) {
			expect(why({ ...fine, post })).toContain('"post" is not a whole number from 1 to');
		}
		expect(why({ ...fine, text: '  ' })).toBe('400 "text" is empty.');
		expect(why({ ...fine, text: 'x'.repeat(11) })).toContain('longer than 10 characters');
		expect(why({ ...fine, kind: 'bug' })).toBe('400 "kind" is not one of: problem, idea.');
		expect(why({ ...fine, question: 'yes' })).toContain('is not true or false');
		expect(why({ ...fine, labels: ['a', 'b', 'c'] })).toContain('more than 2 short texts');
		expect(why({ ...fine, labels: [1] })).toContain('is not a list of texts');
		for (const related of [[0], [1.5], ['3'], 3, [2 ** 31]]) {
			expect(why({ ...fine, related })).toContain('"related" is not a list of whole numbers');
		}
		const many = Array.from({ length: 21 }, (_, place) => place + 1);
		expect(why({ ...fine, related: many })).toBe('400 "related" is more than 20 numbers.');
		expect(why({ ...fine, related: [...many.slice(1), 2] })).toBe('fine');
		expect(why({ ...fine, holder: 'me' })).toContain('"holder" is not known here. It takes: post');
		expect(why({ ...fine, __proto__: undefined, constructor: 1 })).toContain(
			'"constructor" is not'
		);
	});

	it('comes from an address as text', () => {
		const words = new URLSearchParams('post=12&question=true&labels=ui,chat&text=12&kind=idea');
		expect(readWords(takes, words)).toEqual({
			post: 12,
			question: true,
			labels: ['ui', 'chat'],
			text: '12',
			kind: 'idea'
		});
		expect(readWords(takes, [['post', '-1']])).toEqual({ post: '-1' });
		expect(readWords(takes, [['related', '3,5']])).toEqual({ related: [3, 5] });
		expect(readWords(takes, [['related', '3,x']])).toEqual({ related: [3, 'x'] });
	});

	it('is said as JSON Schema', () => {
		expect(schemaOfAll(takes)).toMatchObject({
			type: 'object',
			required: ['post', 'text'],
			additionalProperties: false,
			properties: {
				post: { type: 'integer', minimum: 1 },
				parent: { type: 'integer', minimum: 0 },
				kind: { type: 'string', enum: ['problem', 'idea'] },
				labels: { type: 'array', items: { type: 'string' }, maxItems: 2 },
				related: { type: 'array', items: { type: 'integer', minimum: 1 }, maxItems: 20 }
			}
		});
		expect(schemaOfAll({})).toEqual({
			type: 'object',
			properties: {},
			additionalProperties: false
		});
	});
});
