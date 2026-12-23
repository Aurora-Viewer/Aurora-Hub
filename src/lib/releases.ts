import type { Kind, Status } from './board.ts';
import type { Happening } from './calendar.ts';
import { clockAt, instantOf, plusDays, weekdayOf } from './days.ts';

// The cycle of the releases (docs/SPEC.md, section 7.8). The calendar says when one is, and the rest
// follows: a week for pull requests, then a week of fixes only.

export interface Cycle {
	/** The event of the calendar. */
	release: Happening & { at: Date };
	/** Pull requests are for this release from here on. */
	opens: Date;
	/** From here on, only fixes go in. */
	candidate: Date;
}

const WEEK = 7;

/** The next release, and its two weeks. The one before can have ended in the middle of them. */
export function cycleOf(releases: readonly Happening[], now: Date): Cycle | undefined {
	const all = releases
		.flatMap((one) => (one.at ? [{ ...one, at: one.at }] : []))
		.sort((a, b) => a.at.getTime() - b.at.getTime());
	const place = all.findIndex(({ at }) => at > now);
	const release = all[place];
	if (!release) return undefined;
	const last = all[place - 1]?.at;
	// The same hour, also when the clocks change in between.
	const { day, time } = clockAt(release.at, release.zone);
	const earlier = (days: number) => {
		const then = instantOf(plusDays(day, -days), time, release.zone);
		return last && last > then ? last : then;
	};
	return { release, opens: earlier(2 * WEEK), candidate: earlier(WEEK) };
}

/** How far one is between two moments, from 0 to 1. */
export function shareOf(from: Date, to: Date, now: Date): number {
	const whole = to.getTime() - from.getTime();
	if (whole <= 0) return now >= to ? 1 : 0;
	return Math.min(1, Math.max(0, (now.getTime() - from.getTime()) / whole));
}

export interface Left {
	days: number;
	hours: number;
	minutes: number;
}

/** What is left until then, the minute that runs included. */
export function leftUntil(then: Date, now: Date): Left {
	const minutes = Math.max(0, Math.ceil((then.getTime() - now.getTime()) / 60_000));
	return {
		days: Math.floor(minutes / (24 * 60)),
		hours: Math.floor(minutes / 60) % 24,
		minutes: minutes % 60
	};
}

/** The day to propose for the first release: a Thursday that leaves its week to the fixes. */
export function usualDay(today: string): string {
	const least = plusDays(today, WEEK + 1);
	return plusDays(least, (4 - weekdayOf(least) + 7) % 7);
}

/** What goes in the next release, one list at a time. */
export const SHOWS = ['merged', 'review', 'planned'] as const;
export type Shows = (typeof SHOWS)[number];

/** A pull request, or a release, as GitHub said it. The hub keeps it as text: a time is one too. */
export interface Pull {
	number: number;
	title: string;
	address: string;
	/** Their name on GitHub. Nobody once the account is gone. */
	by: string | null;
	/** Merged, or opened. */
	at: string;
}
export interface Version {
	name: string;
	address: string;
	at: string;
}

export interface Changes {
	project: string;
	/** When GitHub said it. */
	at: string;
	release: Version | null;
	/** One that is newer than the release. */
	beta: Version | null;
	/** Since that release, or ever. The newest ones, and how many there are. */
	merged: { count: number; newest: Pull[] };
	review: { count: number; newest: Pull[] };
}

/** All of them, on GitHub. */
export function pullsOnGitHub({ project, release }: Changes, shows: 'merged' | 'review'): string {
	const asked = shows === 'merged' ? isMerged(release?.at) : IS_IN_REVIEW;
	return `https://github.com/${project}/pulls?q=${encodeURIComponent(asked)}`;
}

/** The words of GitHub's own search. A draft is not to review yet. */
export const IS_IN_REVIEW = 'is:pr is:open draft:false';
export const isMerged = (since: string | undefined): string =>
	`is:pr is:merged${since ? ` merged:>${since}` : ''}`;

/** A problem or an idea the team said yes to, and has not finished. */
export interface Planned {
	id: number;
	kind: Kind;
	title: string;
	status: Status;
	/** Who works on it. */
	by: string | null;
	/** Since when it is so. */
	at: Date;
}
