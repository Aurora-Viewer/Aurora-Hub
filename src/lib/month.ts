import type { Happening } from './calendar.ts';
import { daysFrom, plusDays, plusMonths, weekdayOf } from './days.ts';

// A month at a glance: whole weeks, from Monday to Sunday.

/** An event of several days, in one week: it goes from this day over the next ones. */
export interface Bar {
	event: Happening;
	/** How many days of this week it takes. */
	span: number;
	/** It started before this week, or goes on after it. */
	cameIn: boolean;
	goesOn: boolean;
}

export interface MonthDay {
	day: string;
	/** Its rows for events of several days. Empty where one of them passes, or where another day has one. */
	bars: (Bar | null)[];
	events: Happening[];
}

/** "2026-12", as an address has it. */
export const readMonth = (text: string | null): string | undefined =>
	/^20\d\d-(?:0[1-9]|1[0-2])$/.exec(text ?? '')?.[0];

/** The month that many months later. */
export const plusMonth = (month: string, count: number): string =>
	plusMonths(`${month}-01`, count).slice(0, 7);

/** The Monday it starts with, and the Sunday it ends with. */
export function weeksAround(month: string): { from: string; to: string } {
	const first = `${month}-01`;
	const last = plusDays(plusMonths(first, 1), -1);
	return {
		from: plusDays(first, 1 - weekdayOf(first)),
		to: plusDays(last, 7 - weekdayOf(last))
	};
}

/** The weeks from a Monday to a Sunday, with what there is on each day. */
export function weeksOf(all: readonly Happening[], from: string, to: string): MonthDay[][] {
	const weeks: MonthDay[][] = [];
	for (let monday = from; monday <= to; monday = plusDays(monday, 7)) {
		const sunday = plusDays(monday, 6);
		const week = [0, 1, 2, 3, 4, 5, 6].map((count): MonthDay => {
			const day = plusDays(monday, count);
			const events = all.filter((one) => one.from === day && one.to === day);
			return { day, bars: [], events };
		});
		for (const event of all) {
			if (event.from === event.to || event.from > sunday || event.to < monday) continue;
			const cameIn = event.from < monday;
			const goesOn = event.to > sunday;
			const start = cameIn ? 0 : daysFrom(monday, event.from);
			const span = (goesOn ? 6 : daysFrom(monday, event.to)) - start + 1;
			const taken = week.slice(start, start + span);
			// The first row that is free on all of its days.
			let row = 0;
			while (taken.some(({ bars }) => bars.length > row)) row++;
			for (const [place, { bars }] of taken.entries()) {
				while (bars.length < row) bars.push(null);
				bars.push(place === 0 ? { event, span, cameIn, goesOn } : null);
			}
		}
		weeks.push(week);
	}
	return weeks;
}
