import { describe, expect, it } from 'vitest';
import {
	clockAt,
	daysFrom,
	instantOf,
	plusDays,
	plusMonths,
	readDay,
	readTime,
	readZone,
	weekdayOf
} from './days.ts';

describe('what someone typed', () => {
	it('is a day that exists', () => {
		expect(readDay('2028-02-29')).toBe('2028-02-29');
		for (const wrong of ['2027-02-29', '2026-13-01', '1999-12-31', '24/12/2026', '']) {
			expect(readDay(wrong)).toBeUndefined();
		}
	});

	it('is an hour of the clock', () => {
		expect(readTime('21:00')).toBe('21:00');
		expect(readTime('09:05:00')).toBe('09:05');
		for (const wrong of ['24:00', '9:00', '21:60', '9 pm', '']) {
			expect(readTime(wrong)).toBeUndefined();
		}
	});

	it('is a time zone the computer knows', () => {
		expect(readZone('Asia/Tokyo')).toBe('Asia/Tokyo');
		expect(readZone('europe/paris')).toBe('Europe/Paris');
		for (const wrong of ['Moon/Crater', '../../etc', '+02:00', '', undefined]) {
			expect(readZone(wrong)).toBeUndefined();
		}
	});
});

describe('days', () => {
	it('are counted without a clock', () => {
		expect(plusDays('2026-12-24', 14)).toBe('2027-01-07');
		// The day of 23 hours, and the one of 25.
		expect(plusDays('2027-03-27', 2)).toBe('2027-03-29');
		expect(daysFrom('2027-10-30', '2027-11-01')).toBe(2);
		expect(daysFrom('2027-01-07', '2026-12-24')).toBe(-14);
	});

	it('begin the week on Monday', () => {
		expect(['2026-12-21', '2026-12-24', '2026-12-27'].map(weekdayOf)).toEqual([1, 4, 7]);
	});

	it('are the last one of a month that is too short', () => {
		expect([1, 2, 3, 13].map((count) => plusMonths('2027-01-31', count))).toEqual([
			'2027-02-28',
			'2027-03-31',
			'2027-04-30',
			'2028-02-29'
		]);
		expect(plusMonths('2026-12-24', 1)).toBe('2027-01-24');
	});
});

describe('an hour somewhere', () => {
	const at = (day: string, time: string, zone = 'Europe/Paris') =>
		instantOf(day, time, zone).toISOString();

	it('stays the same when summer time comes', () => {
		expect(at('2027-03-25', '21:00')).toBe('2027-03-25T20:00:00.000Z');
		expect(at('2027-04-01', '21:00')).toBe('2027-04-01T19:00:00.000Z');
		// The day itself: before and after two in the morning.
		expect(at('2027-03-28', '01:30')).toBe('2027-03-28T00:30:00.000Z');
		expect(at('2027-03-28', '21:00')).toBe('2027-03-28T19:00:00.000Z');
	});

	it('that never comes is an hour later', () => {
		const never = instantOf('2027-03-28', '02:30', 'Europe/Paris');
		expect(clockAt(never, 'Europe/Paris')).toEqual({ day: '2027-03-28', time: '03:30' });
	});

	it('that comes twice is the first one', () => {
		expect(at('2027-10-31', '02:30')).toBe('2027-10-31T00:30:00.000Z');
		expect(at('2027-10-31', '03:00')).toBe('2027-10-31T02:00:00.000Z');
	});

	it('is another one elsewhere, and can be another day', () => {
		const release = instantOf('2026-12-24', '21:00', 'Europe/Paris');
		expect(clockAt(release, 'America/New_York')).toEqual({ day: '2026-12-24', time: '15:00' });
		expect(clockAt(release, 'Asia/Tokyo')).toEqual({ day: '2026-12-25', time: '05:00' });
		expect(clockAt(release, 'Asia/Kolkata')).toEqual({ day: '2026-12-25', time: '01:30' });
		// They change their clocks two weeks before Paris.
		expect(at('2027-03-20', '15:00', 'America/New_York')).toBe('2027-03-20T19:00:00.000Z');
		expect(at('2027-03-20', '20:00')).toBe('2027-03-20T19:00:00.000Z');
	});

	it('is read back, every hour of a year', () => {
		for (const zone of ['Europe/Paris', 'America/New_York', 'Australia/Lord_Howe', 'UTC']) {
			for (let hour = 0; hour < 366 * 24; hour += 7) {
				const moment = new Date(Date.UTC(2027, 0, 1, hour));
				const { day, time } = clockAt(moment, zone);
				const back = instantOf(day, time, zone);
				expect(clockAt(back, zone)).toEqual({ day, time });
				// The second of two same hours is read as the first.
				expect(moment.getTime() - back.getTime()).toBeLessThanOrEqual(60 * 60 * 1000);
			}
		}
	});
});
