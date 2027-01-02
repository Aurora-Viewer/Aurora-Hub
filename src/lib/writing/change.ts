import type { Block, Inline } from './written.ts';

// Goes through what someone wrote and draws some of its words in another way: a name after "@", the
// number of an entry of the archive.

/** What these words become, or nothing when they stay as they are. */
type Make = (found: RegExpExecArray) => Inline | undefined;

function changeIn(text: string, pattern: RegExp, make: Make): Inline[] {
	const read: Inline[] = [];
	let from = 0;
	for (const found of text.matchAll(pattern)) {
		const made = make(found);
		if (!made) continue;
		if (found.index > from) read.push({ kind: 'text', text: text.slice(from, found.index) });
		read.push(made);
		from = found.index + found[0].length;
	}
	if (from < text.length) read.push({ kind: 'text', text: text.slice(from) });
	return read;
}

/**
 * The same text, with what the pattern finds made into something else. Never in code, and never in a
 * link, which says where it leads. In bold words only when asked: bold in bold would not show.
 */
export function changeWords(
	written: Block[],
	pattern: RegExp,
	make: Make,
	inBold = false
): Block[] {
	const inLine = (line: Inline[]): Inline[] =>
		line.flatMap((one): Inline[] => {
			if (one.kind === 'text') return changeIn(one.text, pattern, make);
			if (one.kind === 'italic' || one.kind === 'strike' || (one.kind === 'bold' && inBold))
				return [{ ...one, inside: inLine(one.inside) }];
			return [one];
		});
	const inBlocks = (blocks: Block[]): Block[] =>
		blocks.map((block): Block => {
			switch (block.kind) {
				case 'paragraph':
					return { ...block, inside: inLine(block.inside) };
				case 'quote':
					return { ...block, inside: inBlocks(block.inside) };
				case 'list':
					return { ...block, items: block.items.map(inBlocks) };
				case 'code':
					return block;
			}
		});
	return inBlocks(written);
}
