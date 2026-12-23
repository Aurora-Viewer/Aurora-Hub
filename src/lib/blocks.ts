import type { Kind } from './board.ts';
import { readReport, type Fault, type Report, type ReportWrong } from './reports.ts';

// Someone who only reads for a while (docs/SPEC.md, section 7.1), shared by the pages and the server.

/** For how many days. 0 is until a moderator ends it. */
export const LENGTHS = [7, 30, 0] as const;
export type Length = (typeof LENGTHS)[number];

/** What a blocked person is told on top of every page. */
export interface Blocked {
	/** Nothing when a moderator has to end it. */
	until: Date | null;
	fault: Fault;
	words: string | null;
}

/** Someone who is blocked, for the moderators. */
export interface BlockRow extends Blocked {
	id: number;
	/** Nobody's once they delete their account: the same avatar would still be blocked. */
	username: string | null;
	photo: string | null;
	by: string | null;
	createdAt: Date;
	/** What it is about, as long as it is there. */
	post: { id: number; kind: Kind; title: string } | null;
	commentId: number | null;
}

/** Someone to block, from what they wrote. */
export interface ToBlock {
	username: string;
	photo: string | null;
	post: { id: number; kind: Kind; title: string };
	commentId: number | null;
	/** Somebody did it already. */
	already: boolean;
}

export type Blocking = Report & { days: Length };

/** A block as it was sent, or why it says too little or too much. The reason is told as a report is. */
export function readBlocking(
	fault: string,
	typed: string,
	days: string
): Blocking | { why: ReportWrong } {
	const read = readReport(fault, typed);
	if ('why' in read) return read;
	return { ...read, days: LENGTHS.find((one) => String(one) === days) ?? LENGTHS[0] };
}

/** What the last button of the page did, or why it did not. */
export type BlockAnswer =
	| { blocked: { username: string; until: Date | null } }
	/** Undo makes it as if it never was. */
	| { unblocked: { id: number; username: string | null } }
	| { again: { username: string | null } }
	| { why: ReportWrong | 'gone' | 'already' | 'late' | 'failed'; sent?: Record<string, string> };
