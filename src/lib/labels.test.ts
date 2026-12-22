import { describe, expect, it } from 'vitest';
import { readFreezeUntil, readLabelName, releaseDays, writeFreeze } from './labels.ts';

describe('the name of a label', () => {
	it.each([
		['Voice chat', 'voice-chat'],
		['  --Mesh & rigging!  ', 'mesh-rigging'],
		['maya2027', 'maya2027'],
		['x'.repeat(24), 'x'.repeat(24)],
		['x'.repeat(25), undefined],
		['é', undefined],
		['', undefined]
	])('is written like those of GitHub: %s', (typed, name) => {
		expect(readLabelName(typed)).toBe(name);
	});
});

describe('the days a freeze can last until', () => {
	const days = (now: string) => releaseDays(new Date(now)).map((day) => day.toISOString());

	it('are the next Thursdays, at 21:00 in Paris', () => {
		expect(days('2026-12-22T10:00:00Z')).toEqual([
			'2026-12-24T20:00:00.000Z',
			'2026-12-31T20:00:00.000Z',
			'2027-01-07T20:00:00.000Z'
		]);
		// Summer time, and across the change to it.
		expect(days('2026-06-15T12:00:00Z')[0]).toBe('2026-06-18T19:00:00.000Z');
		expect(days('2027-03-24T12:00:00Z').slice(0, 2)).toEqual([
			'2027-03-25T20:00:00.000Z',
			'2027-04-01T19:00:00.000Z'
		]);
	});

	it('do not have the one that is over', () => {
		expect(days('2026-12-24T19:59:00Z')[0]).toBe('2026-12-24T20:00:00.000Z');
		expect(days('2026-12-24T20:00:00Z')[0]).toBe('2026-12-31T20:00:00.000Z');
	});
});

describe('a freeze', () => {
	const now = new Date('2026-06-15T12:00:00Z');
	const until = new Date('2026-06-18T19:00:00Z');

	it('is written, and read back', () => {
		for (const freeze of [undefined, { until: null }, { until }]) {
			expect(readFreezeUntil(writeFreeze(freeze), now)).toEqual(freeze);
		}
	});

	it('is off once its day is over, and when it says nothing', () => {
		expect(readFreezeUntil(until.toISOString(), until)).toBeUndefined();
		expect(readFreezeUntil('', now)).toBeUndefined();
		expect(readFreezeUntil('tomorrow', now)).toBeUndefined();
	});
});
