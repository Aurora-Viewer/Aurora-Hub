import type { Kind } from './board.ts';

// What moderators decide (docs/SPEC.md, section 7.1), shared by the pages and the server.

/** Everyone may see it, nobody else will, it says the same as another post, or it does not. */
export const DECISIONS = ['publish', 'reject', 'merge', 'separate'] as const;
export type Decision = (typeof DECISIONS)[number];

/** The first posts of an account younger than this wait, when it has no payment info on file. */
export const HOLD_DAYS = 7;
/** The most posts one person has waiting. */
export const MOST_WAITING = 3;

const DAY = 24 * 60 * 60 * 1000;
/** How long a merge can be undone. */
export const UNMERGE_LASTS = 30 * DAY;

/** How old an account is, from the day it was made in Second Life. */
export function daysSince(born: string, now: Date): number {
	return Math.max(0, Math.floor((now.getTime() - Date.parse(born)) / DAY));
}

/** What was just decided, for the page to say it and to offer Undo. */
export interface Decided {
	/** The decision itself. */
	id: number;
	what: Decision;
	post: { id: number; title: string };
	/** The post it was merged into, or kept apart from. */
	other: { id: number; title: string } | null;
}

/** A post that was merged into another one. */
export interface MergedPost {
	id: number;
	kind: Kind;
	title: string;
	author: string | null;
	createdAt: Date;
	/** The merge, for whoever may still undo it. */
	undo: number | null;
}
