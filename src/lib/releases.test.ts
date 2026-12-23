import { describe, expect, it } from 'vitest';
import { happeningsOf, type Kept } from './calendar.ts';
import { TEAM_ZONE } from './days.ts';
import { cycleOf, leftUntil, pullsOnGitHub, shareOf, usualDay, type Changes } from './releases.ts';

const kept = (id: number, day: string, repeat: Kept['repeat'] = null): Kept => ({
	id,
	kind: 'release',
	title: null,
	text: null,
	day,
	time: '21:00',
	minutes: null,
	days: 1,
	zone: TEAM_ZONE,
	repeat,
	skipped: [],
	who: null,
	may: false
});
const everyTwoWeeks = { every: 2, unit: 'week', weekdays: [4], until: null, times: null } as const;
const cycle = (events: Kept[], now: string) => {
	const found = cycleOf(happeningsOf(events, '2026-01-01', '2027-12-31', TEAM_ZONE), new Date(now));
	return found && [found.opens, found.candidate, found.release.at].map((at) => at.toISOString());
};

describe('the cycle of the releases', () => {
	const usual = kept(1, '2026-12-03', { ...everyTwoWeeks, weekdays: [4] });

	it('is two weeks before the next release', () => {
		expect(cycle([usual], '2026-12-23T12:00:00Z')).toEqual([
			'2026-12-17T20:00:00.000Z',
			'2026-12-24T20:00:00.000Z',
			'2026-12-31T20:00:00.000Z'
		]);
	});

	it('begins again at the hour of a release', () => {
		expect(cycle([usual], '2026-12-31T19:59:00Z')?.[2]).toBe('2026-12-31T20:00:00.000Z');
		expect(cycle([usual], '2026-12-31T20:00:00Z')?.[2]).toBe('2027-01-14T20:00:00.000Z');
	});

	it('keeps the hour when the clocks change', () => {
		expect(cycle([kept(1, '2027-04-01')], '2027-03-20T12:00:00Z')).toEqual([
			'2027-03-18T20:00:00.000Z',
			'2027-03-25T20:00:00.000Z',
			'2027-04-01T19:00:00.000Z'
		]);
	});

	it('is shorter when the release before was not long ago', () => {
		const events = [kept(1, '2026-12-03'), kept(2, '2026-12-08'), kept(3, '2026-12-18')];
		expect(cycle(events, '2026-12-04T12:00:00Z')).toEqual([
			'2026-12-03T20:00:00.000Z',
			'2026-12-03T20:00:00.000Z',
			'2026-12-08T20:00:00.000Z'
		]);
		expect(cycle(events, '2026-12-09T12:00:00Z')).toEqual([
			'2026-12-08T20:00:00.000Z',
			'2026-12-11T20:00:00.000Z',
			'2026-12-18T20:00:00.000Z'
		]);
	});

	it('is nothing without a release to come', () => {
		expect(cycle([], '2026-12-04T12:00:00Z')).toBeUndefined();
		expect(cycle([kept(1, '2026-12-03')], '2026-12-04T12:00:00Z')).toBeUndefined();
	});
});

it('says how far one is', () => {
	const [from, to] = [new Date('2026-12-17T20:00:00Z'), new Date('2026-12-24T20:00:00Z')];
	expect(shareOf(from, to, new Date('2026-12-21T08:00:00Z'))).toBe(0.5);
	expect(shareOf(from, to, new Date('2026-12-01T08:00:00Z'))).toBe(0);
	expect(shareOf(from, to, new Date('2027-12-01T08:00:00Z'))).toBe(1);
	expect(shareOf(from, from, new Date('2026-12-01T08:00:00Z'))).toBe(0);
	expect(shareOf(from, from, from)).toBe(1);
});

it('says what is left', () => {
	const then = new Date('2026-12-31T20:00:00Z');
	const left = (now: string) => {
		const { days, hours, minutes } = leftUntil(then, new Date(now));
		return [days, hours, minutes];
	};
	expect(left('2026-12-23T17:00:00Z')).toEqual([8, 3, 0]);
	expect(left('2026-12-31T19:59:30Z')).toEqual([0, 0, 1]);
	expect(left('2026-12-31T21:00:00Z')).toEqual([0, 0, 0]);
});

it('proposes a Thursday with a week for the fixes before it', () => {
	expect(usualDay('2026-12-23')).toBe('2026-12-31');
	expect(usualDay('2026-12-24')).toBe('2027-01-07');
	expect(usualDay('2026-12-22')).toBe('2026-12-31');
});

it('finds all the pull requests on GitHub', () => {
	const changes: Changes = {
		project: 'Aurora-Viewer/Made-Up',
		at: '2026-12-23T12:00:00Z',
		release: { name: '1.4', address: '', at: '2026-12-17T20:00:00Z' },
		beta: null,
		merged: { count: 0, newest: [] },
		review: { count: 0, newest: [] }
	};
	const asked = (address: string) => new URL(address).searchParams.get('q');
	expect(asked(pullsOnGitHub(changes, 'merged'))).toBe(
		'is:pr is:merged merged:>2026-12-17T20:00:00Z'
	);
	expect(asked(pullsOnGitHub({ ...changes, release: null }, 'merged'))).toBe('is:pr is:merged');
	expect(pullsOnGitHub(changes, 'review')).toMatch(
		/^https:\/\/github\.com\/Aurora-Viewer\/Made-Up\/pulls\?q=/
	);
});
