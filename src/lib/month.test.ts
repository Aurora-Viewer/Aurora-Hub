import { expect, it } from 'vitest';
import type { Happening } from './calendar.ts';
import { plusMonth, readMonth, weeksAround, weeksOf } from './month.ts';

const event = (id: number, from: string, to = from): Happening => ({
	id,
	on: from,
	kind: from === to ? 'meeting' : 'away',
	title: null,
	text: null,
	time: null,
	minutes: null,
	zone: 'Europe/Paris',
	repeat: null,
	at: null,
	from,
	to,
	hour: null,
	who: null,
	may: false
});

it('reads a month, and goes from one to another', () => {
	expect(readMonth('2026-12')).toBe('2026-12');
	for (const wrong of ['2026-13', '2026-1', 'december', '2026-12-24', null]) {
		expect(readMonth(wrong)).toBeUndefined();
	}
	expect(plusMonth('2026-12', 1)).toBe('2027-01');
	expect(plusMonth('2026-01', -1)).toBe('2025-12');
});

it('shows whole weeks', () => {
	expect(weeksAround('2026-12')).toEqual({ from: '2026-11-30', to: '2027-01-03' });
	// Four weeks to the day.
	expect(weeksAround('2027-02')).toEqual({ from: '2027-02-01', to: '2027-02-28' });
	expect(weeksOf([], '2026-11-30', '2027-01-03').map((week) => week.length)).toEqual([
		7, 7, 7, 7, 7
	]);
});

it('gives an event of several days a row, in each of its weeks', () => {
	const all = [
		event(1, '2026-12-24', '2026-12-29'),
		event(2, '2026-12-25', '2026-12-26'),
		event(3, '2026-12-25'),
		event(4, '2026-12-27', '2026-12-28')
	];
	const said = weeksOf(all, '2026-12-21', '2027-01-03').map((week) =>
		week.map(({ bars, events }) => [
			...bars.map((bar) => bar && `${String(bar.event.id)}×${String(bar.span)}`),
			...events.map(({ id }) => `day ${String(id)}`)
		])
	);
	expect(said).toEqual([
		[[], [], [], ['1×4'], [null, '2×2', 'day 3'], [null, null], [null, '4×1']],
		[['1×2', '4×1'], [null], [], [], [], [], []]
	]);
	const [first, second] = weeksOf(all, '2026-12-21', '2027-01-03');
	expect(first?.[3]?.bars[0]).toMatchObject({ cameIn: false, goesOn: true });
	expect(second?.[0]?.bars[0]).toMatchObject({ cameIn: true, goesOn: false });
});
