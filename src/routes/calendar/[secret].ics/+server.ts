import { error } from '@sveltejs/kit';
import { keyOf, titleOf } from '#lib/calendar.ts';
import { clockAt, plusDays, TEAM_ZONE } from '#lib/days.ts';
import { loadMessages } from '#lib/i18n/index.ts';
import { readCalendar, readLink } from '#lib/server/calendar.ts';
import { database } from '#lib/server/db/index.ts';
import { writeCalendar } from '#lib/server/ical.ts';
import type { RequestHandler } from './$types';

// The calendar for someone's own app (docs/SPEC.md, section 7.8). No app signs in: the secret in the
// address says whose it is. It only reads.

const BEFORE = 60;
const AFTER = 365;

export const GET: RequestHandler = async ({ params, url }) => {
	const db = await database();
	const person = await readLink(db, params.secret);
	if (!person) error(404, 'No such calendar');
	const now = new Date();
	const { day } = clockAt(now, TEAM_ZONE);
	const [events, messages] = await Promise.all([
		readCalendar(db, person, plusDays(day, -BEFORE), plusDays(day, AFTER), TEAM_ZONE),
		loadMessages(person.locale)
	]);
	const text = writeCalendar(events, {
		name: messages.siteName,
		title: (event) => titleOf(event, messages.calendar),
		address: (event) => `${url.origin}/calendar?event=${keyOf(event)}`,
		host: url.host,
		now
	});
	return new Response(text, { headers: { 'content-type': 'text/calendar; charset=utf-8' } });
};
