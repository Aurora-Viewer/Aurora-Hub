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
