import { readTyped, type Status } from './board.ts';
import { can, type Holder } from './roles.ts';

// How a post goes forward (docs/SPEC.md, 5.4 to 5.7), shared by the pages and the server.

/** The fix is checked, or testers have it: what GitHub says between two statuses. */
export const MARKS = ['approved', 'beta'] as const;
export type Mark = (typeof MARKS)[number];

/** One thing the team did with a post, as its readers see it: never who did it. */
export interface Step {
	id: number;
	/** The status from then on. Empty for an update in plain words. */
	status: Status | null;
	/** The version that has it, once released. */
	releasedIn: string | null;
	/** The update, or why the post is not planned. */
	text: string | null;
	mark: Mark | null;
	at: Date;
	/** Done by the person who reads this. */
	mine: boolean;
}

/** An update, or a reason: one or two plain sentences. */
export const LONGEST_SENTENCES = 300;
/** How long whoever did a step can take it back, as long as it is the newest. */
export const UNDO_LASTS = 60 * 60 * 1000;
export const canUndo = (doneAt: Date, now: Date) => now.getTime() - doneAt.getTime() <= UNDO_LASTS;

/** From the first look to an update of Aurora. "Not planned" is beside the way. */
export const WAY = ['new', 'review', 'planned', 'working', 'fixed', 'released'] as const;

/** Decided: the team will do it, or did it. */
export const isApproved = (status: Status) =>
	status !== 'declined' && WAY.indexOf(status) >= WAY.indexOf('planned');

/** Done, in the next update or in one people have. */
export const isOver = (status: Status) => status === 'fixed' || status === 'released';

/** Who may take a post from one status to another. Deciding to do it, or not to, is a right of its own. */
export function mayMove(who: Holder | undefined, from: Status, to: Status): boolean {
	const approver = can(who, 'approve-posts');
	if (to === 'new' || !can(who, 'change-posts')) return false;
	if (from === 'declined') return to === 'review' && approver;
	if (to === 'declined') return approver && !isOver(from);
	// The version can be put right.
	if (from === to) return to === 'released';
	return approver || isApproved(from) === isApproved(to);
}

/** An update, or a reason, or why it cannot be one. */
export function readSentences(typed: string): { text: string } | { why: 'empty' | 'long' } {
	const text = readTyped(typed);
	if (!text) return { why: 'empty' };
	return text.length > LONGEST_SENTENCES ? { why: 'long' } : { text };
}

/** "v0.9.17" and "Aurora 0.9.17" are 0.9.17. */
export function readVersion(typed: string): string | undefined {
	return /^(?:aurora\s*)?(?:viewer\s*)?v?(\d{1,4}(?:\.\d{1,4}){1,3})$/i.exec(typed.trim())?.[1];
}

export interface Part {
	status: (typeof WAY)[number];
	is: 'done' | 'now' | 'next';
	/** When it got there. A post can jump over a status. */
	at: Date | undefined;
}

interface Going {
	status: Status;
	createdAt: Date;
	/** The oldest first. */
	progress: Step[];
}

/** The way of a post, part by part. */
export function wayOf({ status, createdAt, progress }: Going): Part[] {
	const here = WAY.findIndex((one) => one === status);
	return WAY.map((one, place) => ({
		status: one,
		is: place < here ? 'done' : place === here ? 'now' : 'next',
		at:
			place > here
				? undefined
				: one === 'new'
					? createdAt
					: progress.findLast((step) => step.status === one)?.at
	}));
}

/**
 * The team's updates: the one to show, and the ones before it. Once a post is fixed, released or not
 * planned, an update from before says nothing new.
 */
export function updatesOf({ status, progress }: Going): { latest?: Step; earlier: Step[] } {
	const newest = progress.findLastIndex((step) => step.status === null);
	const moved = progress.findLastIndex((step) => step.status !== null);
	const updates = progress.filter((step) => step.status === null).reverse();
	const old = (isOver(status) || status === 'declined') && newest < moved;
	const [latest] = updates;
	return latest && !old ? { latest, earlier: updates.slice(1) } : { earlier: updates };
}
