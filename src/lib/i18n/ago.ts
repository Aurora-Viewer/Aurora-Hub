const UNITS = [
	['year', 365 * 24 * 60 * 60],
	['month', 30 * 24 * 60 * 60],
	['week', 7 * 24 * 60 * 60],
	['day', 24 * 60 * 60],
	['hour', 60 * 60],
	['minute', 60]
] as const;

/** "3 days ago" in the words of a language. Both dates are the server's: a PC's clock can be wrong. */
export function agoIn(locale: string, justNow: string): (then: Date, now: Date) => string {
	const words = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
	return (then, now) => {
		const seconds = (now.getTime() - then.getTime()) / 1000;
		const [unit, lasts] = UNITS.find(([, length]) => seconds >= length) ?? [];
		return unit && lasts ? words.format(-Math.floor(seconds / lasts), unit) : justNow;
	};
}

/** "December 2026". */
export function monthIn(locale: string): (then: Date) => string {
	const words = new Intl.DateTimeFormat(locale, {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});
	return (then) => words.format(then);
}

const HOUR = 60 * 60 * 1000;

/** When a browser was last used. The hub writes it down once an hour. */
export function usedIn(
	ago: (then: Date, now: Date) => string,
	lately: string
): (then: Date, now: Date) => string {
	return (then, now) => (now.getTime() - then.getTime() < HOUR ? lately : ago(then, now));
}

/** "France", from "FR". */
export function countryIn(locale: string): (code: string) => string {
	const words = new Intl.DisplayNames(locale, { type: 'region' });
	return (code) => words.of(code) ?? code;
}

/** "Thu, Dec 24", the same day for everyone, on the server too. */
export function weekdayIn(locale: string): (then: Date) => string {
	const words = new Intl.DateTimeFormat(locale, {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});
	return (then) => words.format(then);
}

/** "22 Dec", with the year when it is another one. The same day for everyone, on the server too. */
export function dayIn(locale: string): (then: Date, now: Date) => string {
	const short = { day: 'numeric', month: 'short', timeZone: 'UTC' } as const;
	const words = new Intl.DateTimeFormat(locale, short);
	const withYear = new Intl.DateTimeFormat(locale, { ...short, year: 'numeric' });
	return (then, now) =>
		(then.getUTCFullYear() === now.getUTCFullYear() ? words : withYear).format(then);
}
