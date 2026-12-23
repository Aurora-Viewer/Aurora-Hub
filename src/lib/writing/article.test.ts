import { describe, expect, it } from 'vitest';
import { fromArticle, fromMarkdown, toMarkdown } from './document.ts';
import { plainArticle, readArticle, readWritten } from './written.ts';

const ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const again = (text: string) => toMarkdown(fromArticle(text));

describe('an article', () => {
	it('has headings of two levels, and pictures', () => {
		const text = `# One\n## Two\n### Three\nText\n![A **hill** \\]](picture:${ID})`;
		expect(readArticle(text)).toMatchObject([
			{ kind: 'heading', level: 1, inside: [{ text: 'One' }] },
			{ kind: 'heading', level: 1, inside: [{ text: 'Two' }] },
			{ kind: 'heading', level: 2, inside: [{ text: 'Three' }] },
			{ kind: 'paragraph' },
			{ kind: 'picture', id: ID, says: 'A **hill** ]' }
		]);
	});

	it.each([
		'## One\n\nText\n\n### Two **bold**',
		`Before\n\n![What it shows](picture:${ID})\n\nAfter`,
		`![](picture:${ID})`,
		'- a\n- b\n\n## After a list\n\n> quoted',
		'## 日本語の見出し'
	])('comes back as it was: %s', (text) => {
		expect(readArticle(again(text))).toEqual(readArticle(text));
		expect(again(again(text))).toBe(again(text));
	});

	it('takes no picture from anywhere else, and none inside a list or a quote', () => {
		for (const typed of [
			'![a](https://example.com/a.png)',
			'![a](picture:1)',
			`![a](picture:${ID}/../secret)`,
			`- ![a](picture:${ID})`,
			`> ## a`
		]) {
			expect(JSON.stringify(readArticle(typed))).not.toMatch(/"kind":"(picture|heading)"/);
		}
	});

	it('gives its words in one line, without its headings', () => {
		expect(
			plainArticle(readArticle(`## Title\n\nOne **two**\n\n![x](picture:${ID})\n\n- three`))
		).toBe('One two three');
	});
});

it('changes nothing for what is written anywhere else', () => {
	const typed = `# 12\n\n![a](picture:${ID})`;
	expect(readWritten(typed)).toMatchObject([{ kind: 'paragraph' }, { kind: 'paragraph' }]);
	expect(readWritten(toMarkdown(fromMarkdown(typed)))).toEqual(readWritten(typed));
});
