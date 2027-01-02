import { changeWords } from '../writing/change.ts';
import type { Block } from '../writing/written.ts';

// "@nova.wren" in what the team writes for itself: on its wall (feed.ts), and in the comments on tasks
// (task-news.ts).

/** Not in an e-mail address nor in the address of a page. */
const NAMED = /(?<![a-z0-9.@/])@([a-z0-9]+(?:\.[a-z0-9]+)?)/gi;

/** The same, for the database to find who is named. A name goes to its end: @nova.wren is not nova. */
export function namedAs(username: string): string {
	const name = username.replace(/[^a-z0-9]/gi, '\\$&');
	return `(?<![a-z0-9.@/])@${name}(?![a-z0-9]${username.includes('.') ? '' : '|\\.[a-z0-9]'})`;
}

/** What someone wrote, with these names in bold after their "@". */
export const markNames = (written: Block[], names: ReadonlySet<string>): Block[] =>
	changeWords(written, NAMED, ([found, name = '']) =>
		names.has(name.toLowerCase())
			? { kind: 'bold', inside: [{ kind: 'text', text: found }] }
			: undefined
	);
