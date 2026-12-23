import { clockAt, plusDays, TEAM_ZONE } from '../days.ts';

/** The days of the calendar, in the words of a language: "2026-12-24" is the same day for everyone. */
export function daysIn(locale: string) {
	const words = (options: Intl.DateTimeFormatOptions) => {
		const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
		return (day: string) => format.format(new Date(`${day}T00:00:00Z`));
	};
	const aMonday = '2024-01-01';
	const [long, short] = [words({ weekday: 'long' }), words({ weekday: 'short' })];
	const month = words({ month: 'long', year: 'numeric' });
	return {
		/** "Thursday, December 24". */
		long: words({ weekday: 'long', day: 'numeric', month: 'long' }),
		/** "Thu, Dec 24". */
		short: words({ weekday: 'short', day: 'numeric', month: 'short' }),
		/** "Dec 24, 2026". */
		full: words({ day: 'numeric', month: 'short', year: 'numeric' }),
		/** "December 2026", a title of its own: French gives it a capital there. */
		month: (day: string) => month(day).replace(/^./, (first) => first.toLocaleUpperCase(locale)),
		/** "Thursday", and "Thu". From 1, Monday. */
		weekday: (number: number) => long(plusDays(aMonday, number - 1)),
		weekdayShort: (number: number) => short(plusDays(aMonday, number - 1))
	};
}

/** "Thu, Dec 24 21:00", by the team's clock: for what was decided, whoever reads it. */
export function hourIn(locale: string): (at: Date | null) => string {
	const { short } = daysIn(locale);
	return (at) => {
		const { day, time } = clockAt(at ?? new Date(0), TEAM_ZONE);
		return `${short(day)} ${time}`;
	};
}
