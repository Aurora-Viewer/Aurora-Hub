import { describe, expect, it } from 'vitest';
import { plainText, readWritten, type Inline } from '../writing/written.ts';
import { markNames, namedAs } from './names.ts';

const names = new Set(['nova.wren', 'kai']);
/** The names that are in bold. */
function marked(text: string): string[] {
	const inLine = (line: Inline[]): string[] =>
		line.flatMap((one) => {
			if (one.kind === 'bold') return one.inside.map((each) => ('text' in each ? each.text : ''));
			return 'inside' in one ? inLine(one.inside) : [];
		});
	return markNames(readWritten(text), names).flatMap(function inBlock(block): string[] {
		if (block.kind === 'paragraph') return inLine(block.inside);
		if (block.kind === 'quote') return block.inside.flatMap(inBlock);
		return block.kind === 'list' ? block.items.flat().flatMap(inBlock) : [];
	});
}

describe('a name after "@"', () => {
	it.each([
		['@nova.wren can you look?', ['@nova.wren']],
		['Ask @Nova.Wren. Or (@kai)!', ['@Nova.Wren', '@kai']],
		['> - it is for @kai', ['@kai']],
		['_@nova.wren_ and @kai, both', ['@nova.wren', '@kai']],
		// Someone else, or not a name at all.
		['@nova.wrens @kai2 @kai.lumen @nobody', []],
		['kai@nova.wren.example', []],
		['https://example.com/@kai', []],
		['`@kai`', []],
		['nova.wren', []]
	])('is read in %s', (text, found) => {
		expect(marked(text)).toEqual(found);
		// The database finds the same ones, but for what is written as code.
		if (text.startsWith('`')) return;
		const inDatabase = [...names].filter((name) => new RegExp(namedAs(name), 'i').test(text));
		expect(inDatabase).toEqual(
			[...names].filter((name) => found.some((one) => one.toLowerCase() === `@${name}`))
		);
	});

	it('leaves the rest of the text as it was', () => {
		const text = 'So, @nova.wren: **bold @kai**, [a link](https://example.com) and @kai.';
		const words = JSON.stringify(markNames(readWritten(text), names));
		expect(words).toContain('"So, "');
		expect(words).toContain('": "');
		expect(plainText(text)).toBe('So, @nova.wren: bold @kai, a link and @kai.');
	});
});
