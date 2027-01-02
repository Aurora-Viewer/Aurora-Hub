import type { Block, Inline } from '../writing/written.ts';

// "@nova.wren" in what the team writes for itself: on its wall (feed.ts), and in the comments on tasks
// (task-news.ts).

/** Not in an e-mail address nor in the address of a page. */
const NAMED = /(?<![a-z0-9.@/])@([a-z0-9]+(?:\.[a-z0-9]+)?)/gi;

/** The same, for the database to find who is named. A name goes to its end: @nova.wren is not nova. */
export function namedAs(username: string): string {
	const name = username.replace(/[^a-z0-9]/gi, '\\$&');
	return `(?<![a-z0-9.@/])@${name}(?![a-z0-9]${username.includes('.') ? '' : '|\\.[a-z0-9]'})`;
}

function markIn(text: string, names: ReadonlySet<string>): Inline[] {
	const read: Inline[] = [];
	let from = 0;
	for (const { 0: found, 1: name = '', index } of text.matchAll(NAMED)) {
		if (!names.has(name.toLowerCase())) continue;
		if (index > from) read.push({ kind: 'text', text: text.slice(from, index) });
		read.push({ kind: 'bold', inside: [{ kind: 'text', text: found }] });
		from = index + found.length;
	}
	if (from < text.length) read.push({ kind: 'text', text: text.slice(from) });
	return read;
}

function markLine(line: Inline[], names: ReadonlySet<string>): Inline[] {
	return line.flatMap((one): Inline[] => {
		if (one.kind === 'text') return markIn(one.text, names);
		// Bold in bold would not show, and a link says where it leads.
		if (one.kind === 'italic' || one.kind === 'strike')
			return [{ ...one, inside: markLine(one.inside, names) }];
		return [one];
	});
}

/** What someone wrote, with these names in bold after their "@". */
export function markNames(written: Block[], names: ReadonlySet<string>): Block[] {
	return written.map((block): Block => {
		switch (block.kind) {
			case 'paragraph':
				return { ...block, inside: markLine(block.inside, names) };
			case 'quote':
				return { ...block, inside: markNames(block.inside, names) };
			case 'list':
				return { ...block, items: block.items.map((item) => markNames(item, names)) };
			case 'code':
				return block;
		}
	});
}
