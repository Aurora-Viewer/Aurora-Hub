import { LONGEST_SEARCH, readRowsShown, readTyped, ROWS_PER_PAGE } from './board.ts';
import type { Column, Priority } from './tasks.ts';
import type { ArticleBlock } from './writing/written.ts';

// The Archive: what was left to do in It's a Plan on the day the team moved here (docs/SPEC.md, 7.4).
// Nobody changes an entry. It only leaves, once it is done.

/** Where an entry was there. What was done or cancelled did not come. */
export const ARCHIVED_COLUMNS = [
	'doing',
	'check',
	'todo',
	'backlog'
] as const satisfies readonly Column[];
export type ArchivedColumn = (typeof ARCHIVED_COLUMNS)[number];

export interface ArchivedComment {
	/** An ISO date. */
	at: string;
	body: string;
}

/** An entry as the file of the import has it. It never has a name. */
export interface ArchivedEntry {
	/** The 5690 of "AV-5690". */
	number: number;
	title: string;
	/** Markdown, as it was there. */
	body: string;
	column: ArchivedColumn;
	priority: Priority | null;
	labels: string[];
	epic: string | null;
	/** The numbers of the entries it is linked to. */
	links: number[];
	/** The oldest first. */
	comments: ArchivedComment[];
	/** When it was written, as an ISO date. */
	at: string;
}

/** An entry in the list. */
export type ArchiveRow = Pick<
	ArchivedEntry,
	'number' | 'title' | 'column' | 'priority' | 'labels' | 'epic'
>;

/** The page of an entry. */
export interface ArchivePage extends ArchiveRow {
	/** With its headings: many of them were written like a short article. */
	written: ArticleBlock[];
	/** The text as it was typed, for an agent. */
	typed: string;
	at: Date;
	comments: { at: Date; written: ArticleBlock[]; typed: string }[];
	/** No title once that one is done, or when it never came: nobody knows what became of it then. */
	links: { number: number; title: string | undefined; done: boolean }[];
}

export type ArchiveFound =
	{ is: 'there'; entry: ArchivePage } | { is: 'done'; at: Date } | { is: 'never' };

/** What someone took out within the hour, or their agent: they can put it back. */
export interface TakenOut {
	number: number;
	title: string;
	at: Date;
	/** The name of the agent. */
	via: string | null;
}

/** What a button did with an entry, or why it did not. */
export type ArchiveAnswer =
	{ did: 'out' | 'back'; number: number } | { why: 'already' | 'late' | 'failed' };

/** The name it had there. */
export const callEntry = (number: number): string => `AV-${String(number)}`;

/** The number that someone typed: "AV-5690", "#5690" or "5690". */
export function readEntryNumber(text: string): number | undefined {
	const [, number] = /^(?:av-|#)?([1-9][0-9]{0,8})$/i.exec(text.trim()) ?? [];
	return number ? Number(number) : undefined;
}

export interface ArchiveSearch {
	/** What was typed, as shown in the search box. */
	text: string;
	/** The choice of the menu: "column:check", "label:render", "epic:1.0 Chat". */
	only: string;
	rows: number;
}

/** What the choice of the menu means. Nothing for anything else. */
export function readArchiveOnly(
	only: string
): { column: ArchivedColumn } | { label: string } | { epic: string } | undefined {
	const [, kind, name = ''] = /^(column|label|epic):(.+)$/s.exec(only) ?? [];
	if (kind === 'label') return { label: name };
	if (kind === 'epic') return { epic: name };
	const column = ARCHIVED_COLUMNS.find((one) => one === name);
	return column && { column };
}

/** Reads the address of the archive. Whatever is odd in it is left out, never an error. */
export function readArchiveSearch(params: Pick<URLSearchParams, 'get'>): ArchiveSearch {
	const only = readTyped(params.get('only') ?? '');
	return {
		text: readTyped(params.get('q') ?? '').slice(0, LONGEST_SEARCH),
		only: readArchiveOnly(only) ? only : '',
		rows: readRowsShown(params)
	};
}

/** The end of the address, without what is already so. */
export function writeArchiveSearch({ text, only, rows }: Partial<ArchiveSearch>): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	if (only) params.set('only', only);
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	return params.toString();
}
