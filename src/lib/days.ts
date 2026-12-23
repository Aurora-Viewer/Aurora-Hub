// Days and hours in a time zone, shared by the pages and the server. A day is its text, "2026-12-24",
// as the database and a field of a form have it: no clock moves it to the day before.

/** Where the team makes its appointments, unless someone says otherwise. */
export const TEAM_ZONE = 'Europe/Paris';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
const write = (at: number) => new Date(at).toISOString().slice(0, 10);

/** A day that exists, in the years someone can mean. */
export function readDay(typed: string): string | undefined {
	const at = /^20\d\d-\d\d-\d\d$/.test(typed) ? startOf(typed) : NaN;
	// February 30 is written, and does not exist.
	return !Number.isNaN(at) && write(at) === typed ? typed : undefined;
}

/** "21:00". Some browsers add the seconds. */
export function readTime(typed: string): string | undefined {
	return /^((?:[01]\d|2[0-3]):[0-5]\d)(?::00)?$/.exec(typed)?.[1];
}

/** One that this computer knows, as it writes it. */
export function readZone(typed: string | undefined): string | undefined {
	if (!typed || !/^[A-Za-z][\w+/-]{1,40}$/.test(typed)) return undefined;
	try {
		return new Intl.DateTimeFormat('en', { timeZone: typed }).resolvedOptions().timeZone;
	} catch {
		return undefined;
	}
}

/** The cookie that keeps the time zone of a browser. */
export const ZONE_COOKIE = 'zone';

/** "New York", as it is written in its time zone. */
export const cityOf = (zone: string): string =>
	(zone.split('/').at(-1) ?? zone).replaceAll('_', ' ');

export const plusDays = (day: string, count: number): string => write(startOf(day) + count * DAY);

/** How many days there are from one to the other. */
export const daysFrom = (from: string, to: string): number =>
	Math.round((startOf(to) - startOf(from)) / DAY);

/** From 1, Monday, to 7, Sunday. */
export const weekdayOf = (day: string): number => new Date(startOf(day)).getUTCDay() || 7;

/** The same day of another month, or its last one when it is shorter. */
export function plusMonths(day: string, count: number): string {
	const [year = 0, month = 0, date = 0] = day.split('-').map(Number);
	const last = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
	return write(Date.UTC(year, month - 1 + count, Math.min(date, last)));
}

/** A month is written "2026-12". */
export const monthOf = (day: string): string => day.slice(0, 7);

const clocks = new Map<string, Intl.DateTimeFormat>();

/** What a clock on the wall says there, as if it were in Greenwich. */
function wallOf(at: number, zone: string): number {
	let clock = clocks.get(zone);
	if (!clock) {
		clock = new Intl.DateTimeFormat('en', {
			timeZone: zone,
			hourCycle: 'h23',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
			second: 'numeric'
		});
		clocks.set(zone, clock);
	}
	const parts = clock.formatToParts(at);
	const read = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((part) => part.type === type)?.value);
	const day = [read('year'), read('month') - 1, read('day')] as const;
	return Date.UTC(...day, read('hour'), read('minute'), read('second'));
}

/**
 * When a clock there says this. An hour that comes twice, when winter time starts, is the first of the
 * two. One that never comes, when summer time starts, is an hour later, as the clocks go.
 */
export function instantOf(day: string, time: string, zone: string): Date {
	const wall = Date.parse(`${day}T${time}:00Z`);
	const shiftAt = (at: number) => wallOf(at, zone) - at;
	const [before, after] = [shiftAt(wall - DAY), shiftAt(wall + DAY)];
	const isRight = (shift: number) => shiftAt(wall - shift) === shift;
	return new Date(wall - (isRight(before) || !isRight(after) ? before : after));
}

/** What a clock there says at that moment. */
export function clockAt(at: Date, zone: string): { day: string; time: string } {
	const wall = new Date(wallOf(at.getTime(), zone)).toISOString();
	return { day: wall.slice(0, 10), time: wall.slice(11, 16) };
}
