import type { Stopped } from './settings.ts';

// Pull requests on GitHub, for who wrote them and who reviews them (docs/SPEC.md, 8.3), shared by the
// pages and the server.

/** How the checks of a change went. */
export const CHECKS = ['none', 'running', 'passed', 'failed'] as const;
export type Checks = (typeof CHECKS)[number];

/** What a review says. A comment says neither yes nor no. */
export const REVIEWS = ['approved', 'changes', 'comment'] as const;
export type Review = (typeof REVIEWS)[number];

export const PULL_STATES = ['open', 'merged', 'closed'] as const;

export interface Pull {
	number: number;
	title: string;
	state: (typeof PULL_STATES)[number];
	draft: boolean;
	/** GitHub is about to merge it. */
	queued: boolean;
	/** It changes the same lines as something that came in since. */
	conflict: boolean;
	checks: Checks;
	labels: string[];
	/** The last commit: a review is about one. */
	head: string;
	/** It changes a file that only a founder can approve. */
	locked: boolean;
	/** Waiting for the team, since then, and with these words. */
	asked: { at: Date; message: string | null } | undefined;
	/** The last thing the team said about it. */
	review:
		| {
				what: Review;
				/** Nothing once their account is deleted. */
				by: string | null;
				text: string | null;
				at: Date;
				head: string | null;
		  }
		| undefined;
	/** When it was merged or closed. */
	endedAt: Date | null;
}

/** Labels of the project that hold a pull request back, and why. */
const HELD = {
	'needs-description': 'description',
	'waiting-for-slot': 'slot',
	'on-hold': 'hold'
} as const;

/** Where a pull request is, which also says what comes next. The most urgent for its author first. */
export const PULL_STEPS = [
	'unchanged',
	'checks',
	'conflict',
	'description',
	'answered',
	'again',
	'ready',
	'waiting',
	'approved',
	'queued',
	'slot',
	'hold',
	'draft',
	'merged',
	'closed'
] as const;
export type PullStep = (typeof PULL_STEPS)[number];

/** The team has not answered since it was asked. */
export const isWaiting = ({ state, asked, review }: Pick<Pull, 'state' | 'asked' | 'review'>) =>
	state === 'open' && !!asked && !(review && review.at > asked.at);

export function stepOf(pull: Pull): PullStep {
	const { state, draft, queued, labels, conflict, checks, review, head } = pull;
	if (state !== 'open') return state;
	if (queued) return 'queued';
	if (draft) return 'draft';
	const held = labels.find((one): one is keyof typeof HELD => one in HELD);
	if (held) return HELD[held];
	if (conflict) return 'conflict';
	if (checks === 'failed') return 'checks';
	if (isWaiting(pull)) return 'waiting';
	if (review?.what === 'approved') return 'approved';
	if (review?.what === 'changes') return review.head === head ? 'unchanged' : 'again';
	return review ? 'answered' : 'ready';
}

/** Its author can ask the team to look at it. */
export const mayAsk = (step: PullStep): boolean =>
	step === 'ready' || step === 'again' || step === 'answered';

/** What the author has to do something about first, then the newest. */
export function inOrder<T extends { step: PullStep; number: number }>(pulls: T[]): T[] {
	return pulls.toSorted(
		(a, b) => PULL_STEPS.indexOf(a.step) - PULL_STEPS.indexOf(b.step) || b.number - a.number
	);
}

export const LONGEST_REQUEST = 500;
export const LONGEST_REVIEW = 4000;

export const pullAddress = (project: string, number: number, page = ''): string =>
	`https://github.com/${project}/pull/${String(number)}${page}`;

/** A pull request of the person who reads it. */
export interface MyPull extends Pull {
	address: string;
	step: PullStep;
}

/** One that the team is asked to look at. */
export interface ToReview extends MyPull {
	/** Whoever wrote it, on the hub. */
	author: string;
	/** Their first one in this project. */
	first: boolean;
	additions: number;
	deletions: number;
	files: number;
	/** The person who reads this wrote it: someone else answers. */
	mine: boolean;
}

/** One line of the bell about a pull request. */
export interface PullNews {
	kind: 'pull';
	/** Its number. */
	id: number;
	title: string;
	at: Date;
	unread: boolean;
	what: Review | 'merged';
	/** Whoever answered. */
	by: string | null;
}

/** What a button of the author did. */
export type AskAnswer =
	| { did: 'asked' | 'cancelled'; number: number }
	| { why: 'changed' | 'long' | Stopped; number: number };

/** What came of an answer to a pull request. */
export type ReviewAnswer =
	| { did: Review; number: number; title: string }
	| {
			/**
			 * Nothing was written, or too much; the box was not ticked; it changed since the page was
			 * opened; only a founder can; GitHub does not answer, or said no; their account has to be
			 * linked again.
			 */
			why: 'empty' | 'long' | 'unread' | 'changed' | 'founders' | 'failed' | 'refused' | 'unlinked';
			number: number;
			what: Review;
	  };
