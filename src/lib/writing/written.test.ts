import { describe, expect, it } from 'vitest';
import { plainText, readWritten, type Block, type Inline } from './written.ts';

const line = (...inside: Inline[]): Block => ({ kind: 'paragraph', inside });
const text = (words: string): Inline => ({ kind: 'text', text: words });

describe('what someone wrote', () => {
	it('keeps its paragraphs and its lines', () => {
		expect(readWritten('One\nTwo\n\nThree')).toEqual([
			line(text('One'), { kind: 'break' }, text('Two')),
			line(text('Three'))
		]);
		expect(readWritten('')).toEqual([]);
	});

	it('has bold, italics, struck text and code', () => {
		expect(readWritten('**a _b_** ~~c~~ `<d>`')).toEqual([
			line(
				{ kind: 'bold', inside: [text('a '), { kind: 'italic', inside: [text('b')] }] },
				text(' '),
				{ kind: 'strike', inside: [text('c')] },
				text(' '),
				{ kind: 'code', text: '<d>' }
			)
		]);
		expect(readWritten('```\n  a **b**\n```')).toEqual([{ kind: 'code', text: '  a **b**' }]);
	});

	it('has lists, one in the other, and quotes', () => {
		expect(readWritten('- a\n- b\n  1. c')).toEqual([
			{
				kind: 'list',
				items: [
					[line(text('a'))],
					[line(text('b')), { kind: 'list', from: 1, items: [[line(text('c'))]] }]
				]
			}
		]);
		expect(readWritten('3. a\n\n4. b')).toMatchObject([{ kind: 'list', from: 3 }]);
		expect(readWritten('> a\n> b')).toEqual([
			{ kind: 'quote', inside: [line(text('a'), { kind: 'break' }, text('b'))] }
		]);
	});

	it('leaves as text what is not in the list', () => {
		for (const typed of [
			'<img src="x" onerror="alert(1)">',
			'<script>alert(1)</script>',
			'# 1234',
			'&lt;b&gt; & &amp;'
		]) {
			expect(readWritten(typed)).toEqual([line(text(typed))]);
		}
	});
});

describe('a link', () => {
	it('takes the place of a picture from another site', () => {
		expect(readWritten('![a](https://example.com/a.png)')).toMatchObject([
			{ inside: [text('!'), { kind: 'link', address: 'https://example.com/a.png' }] }
		]);
	});

	it('is made from an address, and from words, which then say where they lead', () => {
		expect(readWritten('See https://example.com/a_b_c.')).toEqual([
			line(
				text('See '),
				{
					kind: 'link',
					address: 'https://example.com/a_b_c',
					inside: [text('https://example.com/a_b_c')]
				},
				text('.')
			)
		]);
		expect(readWritten('[my bank](https://www.example.com/login)')).toMatchObject([
			{ inside: [{ kind: 'link', site: 'example.com' }] }
		]);
		// Words that look like another address.
		expect(readWritten('[https://secondlife.com](https://example.com)')).toMatchObject([
			{ inside: [{ kind: 'link', site: 'example.com' }] }
		]);
	});

	it('leads to the web only', () => {
		for (const address of ['javascript:alert(1)', 'data:text/html,x', '/sign-out', 'file:///c:/']) {
			const kinds = readWritten(`[a](${address}) <${address}>`).flatMap((block) =>
				block.kind === 'paragraph' ? block.inside.map((one) => one.kind) : []
			);
			expect(new Set(kinds)).toEqual(new Set(['text']));
		}
	});
});

it('fits in one line, without its signs', () => {
	expect(plainText('**Hello**\nyou\n\n- a\n- [b](https://example.com)\n\n> c')).toBe(
		'Hello you a b c'
	);
});
