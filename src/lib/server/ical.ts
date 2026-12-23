import { keyOf, type Happening } from '../calendar.ts';
import { plusDays } from '../days.ts';

// The events as a calendar app reads them (RFC 5545). Each day an event comes is written on its own,
// at its moment: no app has to know how Paris changes its clocks, nor what "only this one" changed.

/** What ends a value or starts another one is written with a backslash. */
const escape = (text: string) =>
	text.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\n/g, '\\n');

/** A line has 75 bytes at most: the next one starts with a space. */
function fold(line: string): string {
	let written = '';
	let size = 0;
	for (const sign of line) {
		const bytes = Buffer.byteLength(sign);
		if (size + bytes > 74) {
			written += '\r\n ';
			size = 1;
		}
		written += sign;
		size += bytes;
	}
	return written;
}

/** "20261224T200000Z". */
const moment = (at: Date) => at.toISOString().replace(/[-:]|\.\d+/g, '');
const wholeDay = (day: string) => day.replaceAll('-', '');

interface Said {
	/** The name of the calendar. */
	name: string;
	title: (event: Happening) => string;
	/** Where the hub shows it. */
	address: (event: Happening) => string;
	/** The name of the site, for the numbers of the events. */
	host: string;
	now: Date;
}

export function writeCalendar(
	events: readonly Happening[],
	{ name, title, address, host, now }: Said
): string {
	const lines = events.flatMap((event) => {
		const { at, from, to, minutes, text } = event;
		const when = at
			? [
					`DTSTART:${moment(at)}`,
					...(minutes ? [`DTEND:${moment(new Date(at.getTime() + minutes * 60_000))}`] : [])
				]
			: // The end of whole days is the day after.
				[`DTSTART;VALUE=DATE:${wholeDay(from)}`, `DTEND;VALUE=DATE:${wholeDay(plusDays(to, 1))}`];
		return [
			'BEGIN:VEVENT',
			`UID:${keyOf(event)}@${host}`,
			`DTSTAMP:${moment(now)}`,
			...when,
			`SUMMARY:${escape(title(event))}`,
			...(text ? [`DESCRIPTION:${escape(text)}`] : []),
			`URL:${address(event)}`,
			'END:VEVENT'
		];
	});
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Aurora Hub//Calendar//EN',
		`X-WR-CALNAME:${escape(name)}`,
		// How often to come back.
		'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
		'X-PUBLISHED-TTL:PT1H',
		...lines,
		'END:VCALENDAR',
		''
	]
		.map(fold)
		.join('\r\n');
}
