import type { Happening } from '#lib/calendar.ts';
import { cityOf, clockAt, TEAM_ZONE } from '#lib/days.ts';
import type { Messages } from '#lib/i18n/en.ts';

// When an event is, in words, for someone in that time zone.

type When = Pick<Happening, 'at' | 'minutes' | 'from' | 'to' | 'hour'>;

/** "21:00 – 22:00", or "The whole day". */
export function sayHours({ at, minutes, hour }: When, zone: string, t: Messages): string {
	if (!at || hour === null) return t.calendar.wholeDay;
	if (!minutes) return hour;
	return `${hour} – ${clockAt(new Date(at.getTime() + minutes * 60_000), zone).time}`;
}

/** "Thursday, December 24", or both ends of several days. */
export function sayDays({ from, to }: When, t: Messages): string {
	const { long, short } = t.calendar.days;
	return from === to ? long(from) : `${short(from)} – ${short(to)}`;
}

/** The same moment by the team's clock, when it says something else: "21:00 in Paris". */
export function sayThere({ at, from, hour }: When, t: Messages): string | undefined {
	if (!at) return undefined;
	const { day, time } = clockAt(at, TEAM_ZONE);
	if (day === from && time === hour) return undefined;
	const when = day === from ? time : `${t.calendar.days.short(day)} ${time}`;
	return t.calendar.there(when, cityOf(TEAM_ZONE));
}
