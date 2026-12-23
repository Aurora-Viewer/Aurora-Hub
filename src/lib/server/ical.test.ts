import { expect, it } from 'vitest';
import type { Happening } from '../calendar.ts';
import { writeCalendar } from './ical.ts';

const event = (some: Partial<Happening>): Happening => ({
	id: 12,
	on: '2026-12-24',
	kind: 'meeting',
	title: 'Weekly meeting',
	text: null,
	time: '21:00',
	minutes: 90,
	zone: 'Europe/Paris',
	repeat: null,
	at: new Date('2026-12-24T20:00:00Z'),
	from: '2026-12-24',
	to: '2026-12-24',
	hour: '21:00',
	who: null,
	may: false,
	...some
});
const write = (...events: Happening[]) =>
	writeCalendar(events, {
		name: 'Aurora',
		title: ({ title }) => title ?? '',
		address: ({ id }) => `https://hub.test/calendar?event=${String(id)}`,
		host: 'hub.test',
		now: new Date('2026-12-20T08:30:00.123Z')
	});

it('writes each event at its moment', () => {
	const text = write(event({}));
	expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
	expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
	expect(text).toContain(
		[
			'BEGIN:VEVENT',
			'UID:12.2026-12-24@hub.test',
			'DTSTAMP:20261220T083000Z',
			'DTSTART:20261224T200000Z',
			'DTEND:20261224T213000Z',
			'SUMMARY:Weekly meeting',
			'URL:https://hub.test/calendar?event=12',
			'END:VEVENT'
		].join('\r\n')
	);
	// A release is a moment.
	expect(write(event({ minutes: null }))).not.toContain('DTEND');
});

it('writes whole days until the day after the last one', () => {
	const text = write(event({ at: null, time: null, hour: null, to: '2026-12-31' }));
	expect(text).toContain('DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20270101\r\n');
});

it('keeps what someone typed in its place', () => {
	const text = write(event({ title: 'Plan; then, talk\\', text: 'One\nEND:VCALENDAR' }));
	expect(text).toContain('SUMMARY:Plan\\; then\\, talk\\\\\r\n');
	expect(text).toContain('DESCRIPTION:One\\nEND:VCALENDAR\r\n');
});

it('folds long lines, between two letters and never inside one', () => {
	const title = '次のリリースの話をする'.repeat(12);
	const lines = write(event({ title })).split('\r\n');
	expect(Math.max(...lines.map((line) => Buffer.byteLength(line)))).toBeLessThanOrEqual(75);
	expect(lines.join('\r\n').replaceAll('\r\n ', '')).toContain(`SUMMARY:${title}`);
});
