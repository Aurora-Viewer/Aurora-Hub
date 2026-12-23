import { describe, expect, it } from 'vitest';
import {
	draftOf,
	happeningsOf,
	keyOf,
	newDraft,
	nextOf,
	planOf,
	readDraft,
	readKey,
	type Draft,
	type Kept
} from './calendar.ts';
import type { Repeat } from './repeat.ts';

const EVERY_TWO_WEEKS: Repeat = {
	every: 2,
	unit: 'week',
	weekdays: [4],
	until: null,
	times: null
};

let last = 0;
const kept = (some: Partial<Kept> = {}): Kept => ({
	id: ++last,
	kind: 'meeting',
	title: null,
	text: null,
	day: '2026-12-24',
	time: '21:00',
	minutes: 60,
	days: 1,
	zone: 'Europe/Paris',
	repeat: null,
	skipped: [],
	who: null,
	may: true,
	...some
});

describe('the days of the events', () => {
	it('keep their hour in Paris when summer time comes, and not elsewhere', () => {
		const release = kept({ kind: 'release', day: '2027-03-18', repeat: EVERY_TWO_WEEKS });
		const hours = (zone: string) =>
			happeningsOf([release], '2027-03-01', '2027-04-30', zone).map(({ from, hour }) => [
				from,
				hour
			]);
		expect(hours('Europe/Paris')).toEqual([
			['2027-03-18', '21:00'],
			['2027-04-01', '21:00'],
			['2027-04-15', '21:00'],
			['2027-04-29', '21:00']
		]);
		// Tokyo has no summer time, and is on the day after.
		expect(hours('Asia/Tokyo')).toEqual([
			['2027-03-19', '05:00'],
			['2027-04-02', '04:00'],
			['2027-04-16', '04:00'],
			['2027-04-30', '04:00']
		]);
	});

	it('are those of who reads them, at both ends of what is asked', () => {
		const evening = kept({ day: '2026-12-31' });
		expect(happeningsOf([evening], '2027-01-01', '2027-01-31', 'Asia/Tokyo')).toHaveLength(1);
		expect(happeningsOf([evening], '2026-12-01', '2026-12-31', 'Asia/Tokyo')).toHaveLength(0);
		const early = kept({ day: '2027-01-01', time: '02:00' });
		expect(happeningsOf([early], '2026-12-01', '2026-12-31', 'America/New_York')).toHaveLength(1);
	});

	it('are the same everywhere for whole days, and count until the last one', () => {
		const away = kept({ kind: 'away', time: null, minutes: null, days: 5, day: '2026-12-28' });
		for (const zone of ['Asia/Tokyo', 'America/New_York']) {
			const [one] = happeningsOf([away], '2027-01-01', '2027-01-31', zone);
			expect(one).toMatchObject({ from: '2026-12-28', to: '2027-01-01', at: null, hour: null });
		}
		expect(happeningsOf([away], '2027-01-02', '2027-01-31', 'UTC')).toEqual([]);
	});

	it('leave out those that were taken away', () => {
		const weekly = kept({
			repeat: { ...EVERY_TWO_WEEKS, every: 1, times: 4 },
			skipped: ['2026-12-31']
		});
		const found = happeningsOf([weekly], '2026-12-01', '2027-03-01', 'Europe/Paris');
		expect(found.map(({ on }) => on)).toEqual(['2026-12-24', '2027-01-07', '2027-01-14']);
	});

	it('come in order, whole days first', () => {
		const [late, early, whole] = [kept(), kept({ time: '09:00' }), kept({ time: null })];
		const found = happeningsOf([late, early, whole], '2026-12-24', '2026-12-24', 'Europe/Paris');
		expect(found.map(({ id }) => id)).toEqual([whole.id, early.id, late.id]);
	});
});

describe('the next event', () => {
	const next = (some: Partial<Kept>[], now: string) =>
		nextOf(happeningsOf(some.map(kept), '2026-12-24', '2027-01-07', 'Europe/Paris'), new Date(now));

	it('is the one that is on, until it ends', () => {
		const both = [{}, { kind: 'release', minutes: null, day: '2026-12-25' }] as const;
		expect(next([...both], '2026-12-24T19:00:00Z')?.kind).toBe('meeting');
		expect(next([...both], '2026-12-24T20:59:00Z')?.kind).toBe('meeting');
		expect(next([...both], '2026-12-24T21:00:00Z')?.kind).toBe('release');
		expect(next([...both], '2026-12-25T20:00:00Z')).toBeUndefined();
	});

	it('is never someone who is away', () => {
		expect(next([{ kind: 'away', time: null }], '2026-12-24T08:00:00Z')).toBeUndefined();
	});

	it('has an hour rather than the whole day', () => {
		const both = [{ kind: 'test', time: null, minutes: null }, {}] as const;
		expect(next([...both], '2026-12-24T08:00:00Z')?.kind).toBe('meeting');
		expect(next([...both], '2026-12-24T22:30:00Z')?.kind).toBe('test');
	});
});

it('is known by its number and its day', () => {
	const key = keyOf({ id: 12, on: '2026-12-24' });
	expect(readKey(key)).toEqual({ id: 12, on: '2026-12-24' });
	for (const wrong of ['12', '12.2026-02-30', 'x.2026-12-24', null]) {
		expect(readKey(wrong)).toBeUndefined();
	}
});

describe('what was typed', () => {
	const draft = (some: Partial<Draft>): Draft => ({ ...newDraft('2026-12-24'), ...some });
	const read = (some: Partial<Draft>) => {
		const found = planOf(draft(some));
		return 'plan' in found ? found.plan : found;
	};

	it('is an event with the usual things', () => {
		expect(read({ title: '  Weekly \n meeting ' })).toEqual({
			kind: 'meeting',
			title: 'Weekly meeting',
			text: null,
			day: '2026-12-24',
			time: '21:00',
			minutes: 60,
			days: 1,
			zone: 'Europe/Paris',
			repeat: null
		});
	});

	it('says which field is wrong', () => {
		expect(read({ day: '2026-02-30' })).toEqual({ wrong: 'day' });
		expect(read({ time: '' })).toEqual({ wrong: 'time' });
		expect(read({ whole: true, last: '2026-12-23' })).toEqual({ wrong: 'last' });
		expect(read({ whole: true, last: '2027-12-23' })).toEqual({ wrong: 'last' });
		expect(read({ repeat: 'custom', every: '0' })).toEqual({ wrong: 'every' });
		expect(read({ repeat: 'week', ends: 'day', until: '2026-12-23' })).toEqual({ wrong: 'until' });
		expect(read({ repeat: 'week', ends: 'times', times: 'ten' })).toEqual({ wrong: 'times' });
		expect(read({ text: 'm'.repeat(1001) })).toEqual({ wrong: 'text' });
	});

	it('follows what the kind can have', () => {
		// A release is a moment, and days away are whole ones.
		expect(read({ kind: 'release', whole: true })).toMatchObject({ time: '21:00', minutes: null });
		expect(read({ kind: 'away', last: '2026-12-28' })).toMatchObject({ time: null, days: 5 });
		expect(read({ kind: 'party' })).toMatchObject({ kind: 'meeting' });
	});

	it('repeats on the day it starts, or on those that were chosen', () => {
		expect(read({ repeat: 'two-weeks' })).toMatchObject({ repeat: EVERY_TWO_WEEKS });
		expect(read({ repeat: 'custom', every: '3' })).toMatchObject({
			repeat: { every: 3, unit: 'week', weekdays: [4] }
		});
		// The Thursday it was typed for is not one of its days.
		expect(read({ repeat: 'custom', weekdays: ['1', '5', '9'] })).toMatchObject({
			day: '2026-12-25',
			repeat: { weekdays: [1, 5] }
		});
		expect(read({ repeat: 'custom', unit: 'month', every: '2', weekdays: ['1'] })).toMatchObject({
			repeat: { every: 2, unit: 'month', weekdays: [] }
		});
	});

	it('is the same event again when nothing was changed', () => {
		const plans: Partial<Kept>[] = [
			{ kind: 'release', minutes: null, repeat: EVERY_TWO_WEEKS },
			{ title: 'Weekly meeting', text: 'What is next', zone: 'Asia/Tokyo', minutes: 30 },
			{ kind: 'away', time: null, minutes: null, days: 4 },
			{ repeat: { ...EVERY_TWO_WEEKS, every: 3, weekdays: [1, 4], times: 6 }, minutes: 45 },
			{ repeat: { every: 1, unit: 'month', weekdays: [], until: '2027-06-24', times: null } }
		];
		for (const some of plans) {
			const { kind, title, text, day, time, minutes, days, zone, repeat } = kept(some);
			const plan = { kind, title, text, day, time, minutes, days, zone, repeat };
			expect(planOf(draftOf(plan))).toEqual({ plan });
		}
	});

	it('comes from a form', () => {
		const form = new FormData();
		form.set('kind', 'test');
		form.set('whole', 'yes');
		form.append('weekday', '1');
		form.append('weekday', '4');
		expect(readDraft(form)).toMatchObject({
			kind: 'test',
			whole: true,
			weekdays: ['1', '4'],
			title: ''
		});
	});
});
