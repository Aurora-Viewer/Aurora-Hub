import { fail } from '@sveltejs/kit';
import { readRowsShown } from '#lib/board.ts';
import { keyOf, readKey, readWhich } from '#lib/calendar.ts';
import { clockAt, monthOf, plusDays, readDay } from '#lib/days.ts';
import { typed } from '#lib/form.ts';
import { readMonth, weeksAround, weeksOf } from '#lib/month.ts';
import { MOST_TIMES } from '#lib/repeat.ts';
import {
	hasLink,
	makeLink,
	readCalendar,
	removeEvent,
	stopLink,
	undoRemoval
} from '#lib/server/calendar.ts';
import { readTheirZone } from '#lib/server/cookies.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad } from './$types';

// The team calendar (docs/SPEC.md, section 7.8): a month, or a list of what comes, which is what a
// phone always shows. The month, the event with its details and what is asked are in the address.

/** How far the list goes. */
const A_YEAR = 365;
/** What an event that comes back asks: how much of it. */
const ASKED = ['change', 'remove'] as const;

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'calendar');
	const { searchParams } = event.url;
	const { zone, known } = readTheirZone(event.cookies);
	const now = new Date();
	const today = clockAt(now, zone).day;
	const open = readKey(searchParams.get('event'));
	const month = readMonth(searchParams.get('month')) ?? monthOf(open?.on ?? today);
	const { from, to } = weeksAround(month);
	const db = await database();
	const [shown, coming, linked] = await Promise.all([
		readCalendar(db, person, from, to, zone),
		readCalendar(db, person, today, plusDays(today, A_YEAR), zone),
		hasLink(db, person)
	]);
	const rows = readRowsShown(searchParams);
	const ask = searchParams.get('ask');
	return {
		zone,
		known,
		today,
		month,
		weeks: weeksOf(shown, from, to),
		list: searchParams.get('view') === 'list',
		coming: coming.slice(0, rows),
		more: coming.length > rows,
		rows,
		open: open && keyOf(open),
		ask: ASKED.find((one) => one === ask),
		linked
	};
};

/** The event a form is about. */
function readAsked(form: FormData) {
	const key = readKey(typed(form, 'event'));
	return key && { ...key, which: readWhich(typed(form, 'which')) ?? ('one' as const) };
}

const gone = () => fail(409, { why: 'gone' as const });

export const actions: Actions = {
	remove: async (event) => {
		const person = allowed(event, 'calendar');
		const asked = readAsked(await event.request.formData());
		const removed = asked && (await removeEvent(await database(), person, asked));
		return removed ? { removed } : gone();
	},

	/** Puts back the one that was just removed. */
	undo: async (event) => {
		const person = allowed(event, 'calendar');
		const form = await event.request.formData();
		const asked = readAsked(form);
		const at = new Date(typed(form, 'at'));
		if (!asked || Number.isNaN(at.getTime())) return gone();
		const times = Number(typed(form, 'times'));
		const removed = {
			...asked,
			at,
			until: readDay(typed(form, 'until')) ?? null,
			times: Number.isInteger(times) && times > 0 && times <= MOST_TIMES ? times : null,
			skipped: typed(form, 'skipped')
				.split(' ')
				.filter((day) => readDay(day) !== undefined)
		};
		return (await undoRemoval(await database(), person, removed)) ? { undone: true } : gone();
	},

	/** The address for a calendar app: it is said once, here. */
	link: async (event) => {
		const person = allowed(event, 'calendar');
		const secret = await makeLink(await database(), person, event.locals.locale);
		return {
			link: `${event.url.host}/calendar/${secret}.ics`,
			secure: event.url.protocol === 'https:'
		};
	},

	unlink: async (event) => {
		await stopLink(await database(), allowed(event, 'calendar'));
		return { stopped: true };
	}
};
