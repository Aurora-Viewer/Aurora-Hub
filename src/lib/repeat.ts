import { daysFrom, plusDays, plusMonths, weekdayOf } from './days.ts';

// The days of an event that comes back (docs/SPEC.md, section 7.8). Days only: the hour and its time
// zone are the event's, so that summer time changes nothing here.

export const UNITS = ['day', 'week', 'month'] as const;
export type Unit = (typeof UNITS)[number];

/** How often, and until when. */
export interface Repeat {
	/** 2, with "week", is every two weeks. */
	every: number;
	unit: Unit;
	/** The days of the week, from 1, Monday. Only with "week". */
	weekdays: number[];
	/** Its last day at the latest. */
	until: string | null;
	/** How many times in all, those that were taken away included. */
	times: number | null;
}
export type Rhythm = Pick<Repeat, 'every' | 'unit' | 'weekdays'>;

export const MOST_EVERY = 99;
export const MOST_TIMES = 200;

/** The usual ones, that take one choice. */
export const RHYTHMS = ['never', 'week', 'two-weeks', 'month', 'custom'] as const;
export type RhythmName = (typeof RHYTHMS)[number];

/** What a usual one is, for an event of that day. */
export function rhythmOf(name: 'week' | 'two-weeks' | 'month', day: string): Rhythm {
	if (name === 'month') return { every: 1, unit: 'month', weekdays: [] };
	return { every: name === 'week' ? 1 : 2, unit: 'week', weekdays: [weekdayOf(day)] };
}

/** The name of a rhythm, for an event of that day. */
export function nameOf(rhythm: Rhythm | null, day: string): RhythmName {
	if (!rhythm) return 'never';
	const { every, unit, weekdays } = rhythm;
	if (unit === 'month' && every === 1) return 'month';
	const isThatDay = weekdays.length === 1 && weekdays[0] === weekdayOf(day);
	if (unit !== 'week' || !isThatDay || every > 2) return 'custom';
	return every === 1 ? 'week' : 'two-weeks';
}

/** The same days, for two events that start together. */
export function isSame(one: Repeat | null | undefined, other: Repeat | null | undefined): boolean {
	const say = (repeat: Repeat | null | undefined) =>
		repeat &&
		[repeat.every, repeat.unit, repeat.weekdays.join(), repeat.until, repeat.times].join(' ');
	return (say(one) ?? '') === (say(other) ?? '');
}

/** Every day of a rhythm, without an end. A week begins on Monday. */
function* rhythmDays(start: string, { every, unit, weekdays }: Rhythm): Generator<string, never> {
	if (unit === 'week') {
		const inOrder = weekdays.length > 0 ? weekdays.toSorted((a, b) => a - b) : [weekdayOf(start)];
		for (let monday = plusDays(start, 1 - weekdayOf(start)); ;) {
			for (const weekday of inOrder) {
				const day = plusDays(monday, weekday - 1);
				if (day >= start) yield day;
			}
			monday = plusDays(monday, 7 * every);
		}
	}
	// From the first day each time: the 31st comes back after February.
	for (let turn = 0; ; turn++) {
		yield unit === 'day' ? plusDays(start, turn * every) : plusMonths(start, turn * every);
	}
}

/** The days it comes, from one day to another, both included. */
export function daysOf(start: string, repeat: Repeat | null, from: string, to: string): string[] {
	if (!repeat) return start >= from && start <= to ? [start] : [];
	const last = repeat.until !== null && repeat.until < to ? repeat.until : to;
	const found: string[] = [];
	let times = 0;
	for (const day of rhythmDays(start, repeat)) {
		times++;
		if (day > last || (repeat.times !== null && times > repeat.times)) return found;
		if (day >= from) found.push(day);
	}
	return found;
}

/** Its first day: the one that was chosen can be a Monday, for an event of every Thursday. */
export function firstOf(start: string, rhythm: Rhythm | null): string {
	return rhythm ? rhythmDays(start, rhythm).next().value : start;
}

/** The same event, with that day and those after it taken away. */
export const before = (repeat: Repeat, day: string): Repeat => ({
	...repeat,
	until: plusDays(day, -1),
	times: null
});

/** What is left of it from that day on. */
export function after(start: string, repeat: Repeat, day: string): Repeat {
	if (repeat.times === null) return repeat;
	const gone = daysOf(start, repeat, start, plusDays(day, -1)).length;
	return { ...repeat, times: repeat.times - gone };
}

/**
 * How far the days that were taken away move with the first day: Thursday to Friday moves them all by
 * one. An event that starts weeks earlier or later comes on the same days, so they stay.
 */
export function shiftOf(from: string, to: string): number {
	const days = daysFrom(from, to);
	return Math.abs(days) < 7 ? days : 0;
}
