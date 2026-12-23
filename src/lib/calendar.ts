import { readTyped } from './board.ts';
import {
	clockAt,
	daysFrom,
	instantOf,
	plusDays,
	readDay,
	readTime,
	readZone,
	TEAM_ZONE,
	weekdayOf
} from './days.ts';
import { typed } from './form.ts';
import {
	after,
	daysOf,
	firstOf,
	MOST_EVERY,
	MOST_TIMES,
	nameOf,
	RHYTHMS,
	rhythmOf,
	UNITS,
	type Repeat,
	type Rhythm,
	type RhythmName
} from './repeat.ts';

// The team calendar (docs/SPEC.md, section 7.8), shared by the pages and the server.

export const EVENT_KINDS = ['release', 'candidate', 'meeting', 'test', 'away'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** An event as it was made up: one for all the days it comes back. */
export interface Plan {
	kind: EventKind;
	/** Empty: the name of its kind, in the language of who reads it. */
	title: string | null;
	text: string | null;
	/** Its first day, where it was made up. */
	day: string;
	/** Its hour, there too. Empty for the whole day. */
	time: string | null;
	/** How long it lasts, when it has an hour. */
	minutes: number | null;
	/** How many days it lasts, when it takes whole ones. */
	days: number;
	/** The time zone where it was made up: 21:00 in Paris stays 21:00 in Paris. */
	zone: string;
	repeat: Repeat | null;
}

/** An event on one of its days, for someone who reads it. */
export interface Happening extends Omit<Plan, 'day' | 'days'> {
	id: number;
	/** The day it is known by, where it was made up. */
	on: string;
	/** When it starts. Empty for the whole day, which is the same day for everyone. */
	at: Date | null;
	/** Where they are: its first and its last day, and its hour. */
	from: string;
	to: string;
	hour: string | null;
	/** Who made it, or who is away. Nobody once their account is deleted. */
	who: { username: string; photo: string | null } | null;
	/** They may change it. */
	may: boolean;
}

/** An event of the calendar, before one asks on which days. */
export interface Kept extends Plan, Pick<Happening, 'id' | 'who' | 'may'> {
	/** The days that were taken away, or that have an event of their own. */
	skipped: string[];
}

/** What is changed or removed, of an event that comes back. */
export const WHICH = ['one', 'next', 'all'] as const;
export type Which = (typeof WHICH)[number];
export const readWhich = (typed: string | null): Which | undefined =>
	WHICH.find((one) => one === typed);

export const LONGEST_EVENT_TITLE = 80;
export const LONGEST_EVENT_TEXT = 1000;
export const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240] as const;
export const USUAL_LENGTH = 60;
/** A release comes out at an hour: the freeze ends then. */
export const USUAL_HOUR = '21:00';
const MOST_DAYS = 60;

/** Whole days, an hour, or as one likes. */
export const takesDays = (kind: EventKind): boolean => kind === 'away';
export const takesHour = (kind: EventKind): boolean => kind === 'release';
/** A release is a moment. */
export const lasts = (kind: EventKind): boolean => kind === 'meeting' || kind === 'test';

/** The days and hours of some events, for who reads them in that time zone. The first one first. */
export function happeningsOf(
	kept: readonly Kept[],
	from: string,
	to: string,
	zone: string
): Happening[] {
	const found = kept.flatMap(({ day, days, skipped, ...rest }) => {
		// A day somewhere can be the one before or after elsewhere.
		const first = plusDays(from, rest.time === null ? 1 - days : -1);
		const last = rest.time === null ? to : plusDays(to, 1);
		return daysOf(day, rest.repeat, first, last)
			.filter((on) => !skipped.includes(on))
			.map((on): Happening => {
				if (rest.time === null) {
					const end = plusDays(on, days - 1);
					return { ...rest, on, at: null, from: on, to: end, hour: null };
				}
				const at = instantOf(on, rest.time, rest.zone);
				const here = clockAt(at, zone);
				return { ...rest, on, at, from: here.day, to: here.day, hour: here.time };
			})
			.filter((one) => one.to >= from && one.from <= to);
	});
	const order = ({ from, hour, id }: Happening) =>
		`${from} ${hour ?? ''} ${String(id).padStart(9, '0')}`;
	return found.sort((a, b) => (order(a) < order(b) ? -1 : 1));
}

/** What is meant of an event that comes back: that day alone, or from it on, or all of it. */
export function planFrom(whole: Plan, on: string, which: Which): Plan {
	const { kind, title, text, day, time, minutes, days, zone, repeat } = whole;
	const plan = { kind, title, text, day, time, minutes, days, zone, repeat };
	if (!repeat || which === 'all') return plan;
	return { ...plan, day: on, repeat: which === 'one' ? null : after(day, repeat, on) };
}

/** One of them, as an address has it: "12.2026-12-24". */
export const keyOf = ({ id, on }: Pick<Happening, 'id' | 'on'>): string => `${String(id)}.${on}`;

export function readKey(text: string | null): { id: number; on: string } | undefined {
	const [, id, day] = /^([1-9][0-9]{0,8})\.(.+)$/.exec(text ?? '') ?? [];
	const on = readDay(day ?? '');
	return on === undefined ? undefined : { id: Number(id), on };
}

/** The bar on top reminds of what comes in the next days, and of nothing later. */
export const REMINDS = 14;

/** What the bar says: what is on, or comes next. Someone's days away are not an appointment. */
export function nextOf(all: readonly Happening[], now: Date): Happening | undefined {
	const coming = all.filter(({ kind, at, minutes }) => {
		if (kind === 'away') return false;
		return at === null || at.getTime() + (minutes ?? 0) * 60_000 > now.getTime();
	});
	// Something for the whole day does not hide what has an hour that day.
	return coming.find(({ at, from }) => at || !coming.some((one) => one.at && one.from === from));
}

/** How it is called. Someone's days away say whose they are. */
export function titleOf(
	{ kind, title, who }: Pick<Happening, 'kind' | 'title'> & Partial<Pick<Happening, 'who'>>,
	words: { kinds: Record<EventKind, string>; away: (name: string) => string }
): string {
	if (kind === 'away' && who) return words.away(who.username);
	return title ?? words.kinds[kind];
}

/** What the bar on top says of an event. */
export interface Reminder extends Pick<Happening, 'id' | 'on' | 'kind' | 'title' | 'hour'> {
	/** 0 today, 1 tomorrow. */
	inDays: number;
	/** It has begun. */
	now: boolean;
}

export const reminderOf = (
	{ id, on, kind, title, hour, at, from }: Happening,
	today: string,
	now: Date
): Reminder => ({
	...{ id, on, kind, title, hour },
	inDays: Math.max(0, daysFrom(today, from)),
	now: at !== null && at.getTime() <= now.getTime()
});

/** An event as a form has it: everything is text, and nothing is sure. */
export interface Draft {
	kind: string;
	title: string;
	day: string;
	whole: boolean;
	time: string;
	minutes: string;
	zone: string;
	last: string;
	repeat: string;
	every: string;
	unit: string;
	weekdays: string[];
	ends: string;
	until: string;
	times: string;
	text: string;
}

export function readDraft(form: FormData): Draft {
	const read = (field: string) => typed(form, field);
	return {
		kind: read('kind'),
		title: read('title'),
		day: read('day'),
		whole: read('whole') === 'yes',
		time: read('time'),
		minutes: read('minutes'),
		zone: read('zone'),
		last: read('last'),
		repeat: read('repeat'),
		every: read('every'),
		unit: read('unit'),
		weekdays: form.getAll('weekday').filter((one) => typeof one === 'string'),
		ends: read('ends'),
		until: read('until'),
		times: read('times'),
		text: read('text')
	};
}

/** What the form shows before anything is typed. A release usually comes every two weeks. */
export const newDraft = (day: string, kind: EventKind = 'meeting'): Draft =>
	draftOf({
		kind,
		title: null,
		text: null,
		day,
		time: takesDays(kind) ? null : USUAL_HOUR,
		minutes: lasts(kind) ? USUAL_LENGTH : null,
		days: 1,
		zone: TEAM_ZONE,
		repeat: kind === 'release' ? { ...rhythmOf('two-weeks', day), until: null, times: null } : null
	});

/** An event that is there, in the form. What it does not have gets something usual. */
export function draftOf(plan: Plan): Draft {
	const { kind, title, text, day, time, minutes, days, zone, repeat } = plan;
	return {
		kind,
		title: title ?? '',
		day,
		whole: time === null,
		time: time ?? USUAL_HOUR,
		minutes: String(minutes ?? USUAL_LENGTH),
		zone,
		last: days > 1 ? plusDays(day, days - 1) : '',
		repeat: nameOf(repeat, day),
		every: String(repeat?.every ?? 1),
		unit: repeat?.unit ?? 'week',
		weekdays: (repeat?.weekdays ?? []).map(String),
		ends: repeat?.until ? 'day' : repeat?.times ? 'times' : 'never',
		until: repeat?.until ?? '',
		times: String(repeat?.times ?? 10),
		text: text ?? ''
	};
}

/** The field to put right. */
export type WrongField = 'day' | 'time' | 'last' | 'every' | 'until' | 'times' | 'text';

const readCount = (typed: string, most: number): number | undefined => {
	const count = /^[1-9][0-9]{0,2}$/.test(typed.trim()) ? Number(typed) : undefined;
	return count !== undefined && count <= most ? count : undefined;
};

function readRhythm(
	name: Exclude<RhythmName, 'never'>,
	draft: Draft,
	day: string
): Rhythm | undefined {
	if (name !== 'custom') return rhythmOf(name, day);
	const every = readCount(draft.every, MOST_EVERY);
	if (every === undefined) return undefined;
	const unit = UNITS.find((one) => one === draft.unit) ?? 'week';
	if (unit !== 'week') return { every, unit, weekdays: [] };
	const weekdays = [1, 2, 3, 4, 5, 6, 7].filter((one) => draft.weekdays.includes(String(one)));
	// On no day of the week: the one it starts on.
	return { every, unit, weekdays: weekdays.length > 0 ? weekdays : [weekdayOf(day)] };
}

function readRepeat(draft: Draft, day: string): Repeat | null | { wrong: WrongField } {
	const name = RHYTHMS.find((one) => one === draft.repeat) ?? 'never';
	if (name === 'never') return null;
	const rhythm = readRhythm(name, draft, day);
	if (!rhythm) return { wrong: 'every' };
	if (draft.ends === 'day') {
		const until = readDay(draft.until);
		if (until === undefined || until < firstOf(day, rhythm)) return { wrong: 'until' };
		return { ...rhythm, until, times: null };
	}
	if (draft.ends === 'times') {
		const times = readCount(draft.times, MOST_TIMES);
		return times === undefined ? { wrong: 'times' } : { ...rhythm, until: null, times };
	}
	return { ...rhythm, until: null, times: null };
}

/** What was typed, or the first field that is wrong. */
export function planOf(draft: Draft): { plan: Plan } | { wrong: WrongField } {
	const kind = EVENT_KINDS.find((one) => one === draft.kind) ?? 'meeting';
	const typedDay = readDay(draft.day);
	if (typedDay === undefined) return { wrong: 'day' };
	const whole = takesDays(kind) || (draft.whole && !takesHour(kind));
	const time = whole ? null : readTime(draft.time);
	if (time === undefined) return { wrong: 'time' };
	const last = whole && draft.last !== '' ? readDay(draft.last) : typedDay;
	const days = last === undefined ? 0 : daysFrom(typedDay, last) + 1;
	if (days < 1 || days > MOST_DAYS) return { wrong: 'last' };
	const repeat = readRepeat(draft, typedDay);
	if (repeat && 'wrong' in repeat) return repeat;
	const title = readTyped(draft.title.replace(/\s+/g, ' ')).slice(0, LONGEST_EVENT_TITLE);
	const text = readTyped(draft.text);
	if (text.length > LONGEST_EVENT_TEXT) return { wrong: 'text' };
	const minutes = LENGTHS.find((one) => String(one) === draft.minutes) ?? USUAL_LENGTH;
	return {
		plan: {
			kind,
			// Days away have the name of who is away.
			title: takesDays(kind) ? null : title || null,
			text: text || null,
			day: firstOf(typedDay, repeat),
			time,
			minutes: whole || !lasts(kind) ? null : minutes,
			days,
			zone: readZone(draft.zone) ?? TEAM_ZONE,
			repeat
		}
	};
}
