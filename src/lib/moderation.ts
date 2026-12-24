import type { Kind, Signed } from './board.ts';
import { can, leads, type Holder, type Role } from './roles.ts';

// What moderators decide (docs/SPEC.md, section 7.1), shared by the pages and the server.

/**
 * Everyone may see it, nobody else will, it says the same as another post, or it does not. It is too
 * early to say that the team will do it. It is spam or not, and a picture is for adults or not. What
 * someone reported stays, or a comment does not.
 */
export const IN_QUEUE = [
	'publish',
	'reject',
	'merge',
	'separate',
	'not-yet',
	'hide',
	'not-spam',
	'adult',
	'not-adult',
	'keep',
	'keep-comment',
	'hide-comment'
] as const;
/** And what is only decided on the page of a post: everyone sees one of its comments again. */
export const DECISIONS = [...IN_QUEUE, 'show-comment'] as const;

const DAY = 24 * 60 * 60 * 1000;
/** How long a merge can be undone. */
export const UNMERGE_LASTS = 30 * DAY;

/** How old an account is, from the day it was made in Second Life. */
export function daysSince(born: string, now: Date): number {
	return Math.max(0, Math.floor((now.getTime() - Date.parse(born)) / DAY));
}

/** Whoever reads a page, as far as their rights go. */
export type Reader = Holder & { role: Role };

/**
 * Who may hide what someone wrote, and show it again. Never what is theirs. What someone of the team
 * wrote is for whoever answers for the team.
 */
export function mayHide(
	who: Reader | undefined,
	{ mine, fromTeam }: { mine: boolean; fromTeam: boolean }
): boolean {
	return who !== undefined && can(who, 'moderation') && !mine && (!fromTeam || leads(who.role));
}

/** Who may tell the moderators about it: whoever is signed in and may not hide it themselves. */
export function mayReport(
	who: Reader | undefined,
	by: { mine: boolean; fromTeam: boolean }
): boolean {
	return who !== undefined && !by.mine && !mayHide(who, by);
}

/**
 * Who may block someone, from what they wrote. Never themselves, nor someone of the team: what these
 * may do comes with their role, which is for the founders.
 */
export function mayBlock(
	who: Reader | undefined,
	{ mine, fromTeam }: { mine: boolean; fromTeam: boolean }
): boolean {
	return who !== undefined && can(who, 'moderation') && !mine && !fromTeam;
}

/** What was just decided, for the page to say it and to offer Undo. */
export interface Decided {
	/** The decision itself. */
	id: number;
	what: (typeof IN_QUEUE)[number];
	post: { id: number; title: string };
	/** The post it was merged into, or kept apart from. */
	other: { id: number; title: string } | null;
	/** What came from the boards before the hub has nobody to tell, nor does a deleted account. */
	hasAuthor: boolean;
	/** Who wrote what was hidden or refused, when they can be blocked for it. */
	writer: { username: string; commentId: number | null } | null;
}

/** The same, for what is kept with the steps of a post and not as a decision. */
export interface Answered {
	what: 'started' | 'opened-again' | 'declined';
	post: { id: number; title: string; kind: Kind };
	/** What Undo takes back. Nothing when only the issue changed. */
	step?: number | undefined;
}

/** A post that was merged into another one. */
export interface MergedPost extends Signed {
	id: number;
	kind: Kind;
	title: string;
	createdAt: Date;
	/** The merge, for whoever may still undo it. */
	undo: number | null;
}

/** A post that may say the same as another one: nobody merged them, nor kept them separate. */
export interface Double {
	id: number;
	title: string;
}
