import { describe, expect, it } from 'vitest';
import {
	after,
	before,
	daysOf,
	firstOf,
	nameOf,
	rhythmOf,
	shiftOf,
	type Repeat
} from './repeat.ts';

const repeat = (some: Partial<Repeat>): Repeat => ({
	every: 1,
	unit: 'week',
	weekdays: [],
	until: null,
	times: null,
	...some
});
// A Thursday.
const START = '2026-12-24';
const days = (some: Partial<Repeat>, from = START, to = '2027-02-10', start = START) =>
	daysOf(start, repeat(some), from, to);

describe('an event that comes back', () => {
	it('is there once without a rhythm', () => {
		expect(daysOf(START, null, '2026-12-01', '2026-12-31')).toEqual([START]);
		expect(daysOf(START, null, '2026-12-25', '2026-12-31')).toEqual([]);
	});

	it('comes every two weeks, across the year', () => {
		expect(days({ every: 2, weekdays: [4] })).toEqual([
			'2026-12-24',
			'2027-01-07',
			'2027-01-21',
			'2027-02-04'
		]);
		// Asked from the middle, it keeps its weeks.
		expect(days({ every: 2, weekdays: [4] }, '2027-01-01', '2027-01-31')).toEqual([
			'2027-01-07',
			'2027-01-21'
		]);
	});

	it('comes on several days of the week, never before it starts', () => {
		expect(days({ every: 2, weekdays: [5, 1, 4] }, START, '2027-01-10')).toEqual([
			'2026-12-24',
			'2026-12-25',
			'2027-01-04',
			'2027-01-07',
			'2027-01-08'
		]);
	});

	it('comes every so many days, or months', () => {
		expect(days({ unit: 'day', every: 10 }, START, '2027-01-15')).toEqual([
			'2026-12-24',
			'2027-01-03',
			'2027-01-13'
		]);
		// The 31st is the last day of a shorter month, and the 31st again after it.
		expect(days({ unit: 'month' }, '2027-01-31', '2027-05-01', '2027-01-31')).toEqual([
			'2027-01-31',
			'2027-02-28',
			'2027-03-31',
			'2027-04-30'
		]);
	});

	it('ends on its last day', () => {
		expect(days({ weekdays: [4], until: '2027-01-07' })).toHaveLength(3);
		expect(days({ weekdays: [4], until: '2027-01-06' })).toHaveLength(2);
		expect(days({ weekdays: [4], until: '2026-12-23' })).toEqual([]);
	});

	it('ends after so many times, wherever one looks from', () => {
		expect(days({ weekdays: [4], times: 3 })).toEqual(['2026-12-24', '2026-12-31', '2027-01-07']);
		expect(days({ weekdays: [4], times: 3 }, '2027-01-01')).toEqual(['2027-01-07']);
	});
});

it('starts on the first day of its rhythm', () => {
	expect(firstOf('2026-12-22', repeat({ weekdays: [4] }))).toBe(START);
	expect(firstOf('2026-12-25', repeat({ weekdays: [4] }))).toBe('2026-12-31');
	expect(firstOf(START, null)).toBe(START);
});

it('is cut in two without losing a day', () => {
	for (const some of [{ times: 10 }, { until: '2027-03-01' }, { every: 2, times: 6 }]) {
		const whole = repeat({ weekdays: [1, 4], ...some });
		const all = daysOf(START, whole, START, '2028-01-01');
		const day = all[3] ?? '';
		const first = daysOf(START, before(whole, day), START, '2028-01-01');
		const rest = daysOf(day, after(START, whole, day), day, '2028-01-01');
		expect(first).toEqual(all.slice(0, 3));
		expect(rest).toEqual(all.slice(3));
	}
});

describe('the name of a rhythm', () => {
	it('is found again', () => {
		for (const name of ['week', 'two-weeks', 'month'] as const) {
			expect(nameOf(rhythmOf(name, START), START)).toBe(name);
		}
		expect(nameOf(null, START)).toBe('never');
	});

	it('is a custom one for all the others', () => {
		for (const some of [{ weekdays: [1, 4] }, { weekdays: [5] }, { every: 3, weekdays: [4] }]) {
			expect(nameOf(repeat(some), START)).toBe('custom');
		}
		expect(nameOf(repeat({ unit: 'day' }), START)).toBe('custom');
		expect(nameOf(repeat({ unit: 'month', every: 2 }), START)).toBe('custom');
	});
});

it('moves the days taken away with the day of the week', () => {
	expect(shiftOf(START, '2026-12-25')).toBe(1);
	expect(shiftOf(START, '2026-12-22')).toBe(-2);
	expect(shiftOf(START, '2026-12-10')).toBe(0);
});
