import { describe, expect, it } from 'vitest';
import { fromMarkdown, schema, toMarkdown } from './document.ts';
import { readWritten } from './written.ts';

const again = (text: string) => toMarkdown(fromMarkdown(text));
const { nodes, marks } = schema;
const paragraph = (...inside: Parameters<typeof nodes.paragraph.create>[1][]) =>
	nodes.doc.create(null, nodes.paragraph.create(null, inside.flat() as never));

describe('a text opened in the editor', () => {
	it.each([
		'Hello',
		'One\nTwo\n\nThree',
		'**bold** *italic* ~~gone~~ `a * b`',
		'- a\n- b\n  - c\n- d',
		'3. a\n4. b',
		'> a\n>\n> b',
		'```\n  a **b**\n\n```',
		'[words](https://example.com/a_(b))',
		'日本語の**太字**です'
	])('comes back as it was: %s', (text) => {
		expect(readWritten(again(text))).toEqual(readWritten(text));
		// Once written by the editor, it does not change any more.
		expect(again(again(text))).toBe(again(text));
	});

	it('can be empty', () => {
		expect(again('')).toBe('');
		expect(toMarkdown(nodes.doc.create(null, nodes.paragraph.create()))).toBe('');
	});
});

describe('what someone types', () => {
	it('stays a text when it looks like Markdown', () => {
		for (const typed of [
			'1. not a list',
			'- not a list',
			'> no',
			'*no* **no** _no_ ~~no~~ `no`',
			'[no](https://example.com)',
			'```',
			'# 12',
			'a \\* b',
			'<b>no</b> &amp;'
		]) {
			const text = toMarkdown(paragraph(schema.text(typed)));
			const plain = readWritten(text)
				.flatMap((block) => (block.kind === 'paragraph' ? block.inside : []))
				.map((one) => (one.kind === 'link' ? one.address : 'text' in one ? one.text : '?'))
				.join('');
			expect(plain).toBe(typed);
		}
	});

	it('stays a text after a new line too', () => {
		const typed = paragraph(
			schema.text('a'),
			nodes.line_break.create(),
			schema.text('- b'),
			nodes.line_break.create(),
			schema.text('1. c'),
			nodes.line_break.create()
		);
		expect(readWritten(toMarkdown(typed))).toMatchObject([
			{
				kind: 'paragraph',
				inside: [
					{ text: 'a' },
					{ kind: 'break' },
					{ text: '- b' },
					{ kind: 'break' },
					{ text: '1. c' }
				]
			}
		]);
	});

	it('keeps a link and its words', () => {
		const link = marks.link.create({ href: 'https://example.com/a' });
		const typed = paragraph(schema.text('See '), schema.text('https://example.com/a', [link]));
		expect(readWritten(toMarkdown(typed))).toEqual(readWritten('See https://example.com/a'));
	});
});
