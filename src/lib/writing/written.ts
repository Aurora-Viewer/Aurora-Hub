import type { Token } from 'markdown-it';
import { markdown } from './markdown.ts';

// What people write, as a page shows it. It is read into this list of known things, and a component
// draws each one: no HTML is ever made from what someone typed.

export type Inline =
	| { kind: 'text'; text: string }
	| { kind: 'code'; text: string }
	| { kind: 'break' }
	| { kind: 'bold'; inside: Inline[] }
	| { kind: 'italic'; inside: Inline[] }
	| { kind: 'strike'; inside: Inline[] }
	/** `site` is there when the words of the link do not say where it leads. */
	| { kind: 'link'; address: string; site?: string; inside: Inline[] };

export type Block =
	| { kind: 'paragraph'; inside: Inline[] }
	| { kind: 'code'; text: string }
	| { kind: 'quote'; inside: Block[] }
	/** `from` is the number of the first item, when the list has numbers. */
	| { kind: 'list'; from?: number; items: Block[][] };

const MARKS = { strong: 'bold', em: 'italic', s: 'strike' } as const;

/** Takes the tokens up to the one that closes what was just opened. */
function insideOf(tokens: Token[], open: number): Token[] {
	let depth = 0;
	for (let at = open; at < tokens.length; at++) {
		depth += tokens[at]?.nesting ?? 0;
		if (depth === 0) return tokens.slice(open + 1, at);
	}
	return tokens.slice(open + 1);
}

function readInline(tokens: Token[]): Inline[] {
	const read: Inline[] = [];
	for (let at = 0; at < tokens.length; at++) {
		const token = tokens[at];
		if (!token) continue;
		if (token.nesting === 1) {
			const within = insideOf(tokens, at);
			at += within.length + 1;
			const inside = readInline(within);
			const mark = MARKS[token.tag as keyof typeof MARKS] as Inline['kind'] | undefined;
			if (token.type === 'link_open') {
				read.push(linkTo(String(token.attrGet('href') ?? ''), inside));
			} else if (mark === 'bold' || mark === 'italic' || mark === 'strike') {
				read.push({ kind: mark, inside });
			} else {
				read.push(...inside);
			}
		} else if (token.type === 'softbreak' || token.type === 'hardbreak') {
			// A new line is a new line, as in the box it was typed in.
			read.push({ kind: 'break' });
		} else if (token.type === 'code_inline') {
			read.push({ kind: 'code', text: token.content });
		} else if (token.content) {
			const last = read.at(-1);
			if (last?.kind === 'text') last.text += token.content;
			else read.push({ kind: 'text', text: token.content });
		}
	}
	return read;
}

/** Words can say one site and lead to another: the reader sees which one before they press. */
function linkTo(address: string, inside: Inline[]): Inline {
	const site = URL.parse(address)?.hostname.replace(/^www\./, '') ?? '';
	const words = inlineText(inside);
	const plain = /^https?:\/\//i.test(words) && URL.parse(words)?.href === URL.parse(address)?.href;
	return { kind: 'link', address, ...(plain ? {} : { site }), inside };
}

function readBlocks(tokens: Token[]): Block[] {
	const read: Block[] = [];
	for (let at = 0; at < tokens.length; at++) {
		const token = tokens[at];
		if (token?.type === 'fence') {
			read.push({ kind: 'code', text: token.content.replace(/\n$/, '') });
		}
		if (token?.nesting !== 1) continue;
		const within = insideOf(tokens, at);
		at += within.length + 1;
		if (token.type === 'paragraph_open') {
			read.push({
				kind: 'paragraph',
				inside: readInline(within.flatMap((one) => one.children ?? []))
			});
		} else if (token.type === 'blockquote_open') {
			read.push({ kind: 'quote', inside: readBlocks(within) });
		} else {
			const items: Block[][] = [];
			for (let item = 0; item < within.length; item++) {
				const one = insideOf(within, item);
				items.push(readBlocks(one));
				item += one.length + 1;
			}
			const from = Number(token.attrGet('start') ?? 1);
			read.push({ kind: 'list', ...(token.type === 'ordered_list_open' ? { from } : {}), items });
		}
	}
	return read;
}

/** Reads a text someone typed. */
export function readWritten(text: string): Block[] {
	return readBlocks(markdown.parse(text, {}));
}

function inlineText(inside: Inline[]): string {
	return inside
		.map((one) => {
			if (one.kind === 'break') return ' ';
			return 'inside' in one ? inlineText(one.inside) : one.text;
		})
		.join('');
}

function blockText(block: Block): string {
	switch (block.kind) {
		case 'paragraph':
			return inlineText(block.inside);
		case 'code':
			return block.text;
		case 'quote':
			return block.inside.map(blockText).join(' ');
		case 'list':
			return block.items.map((item) => item.map(blockText).join(' ')).join(' ');
	}
}

/** The same text in one line, without its signs. */
export function plainText(text: string): string {
	return readWritten(text).map(blockText).join(' ').replace(/\s+/g, ' ').trim();
}
