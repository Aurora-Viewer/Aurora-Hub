import { error, fail, redirect } from '@sveltejs/kit';
import {
	draftOf,
	EVENT_KINDS,
	keyOf,
	newDraft,
	planFrom,
	planOf,
	readDraft,
	readKey,
	readWhich
} from '#lib/calendar.ts';
import { clockAt, readDay, TEAM_ZONE } from '#lib/days.ts';
import { addEvent, changeEvent, readEvent } from '#lib/server/calendar.ts';
import { readTheirZone } from '#lib/server/cookies.ts';
import { database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

// An event of the calendar, new or changed. Which one it is, and how much of one that comes back, are
// in the address.

const readAsked = ({ url: { searchParams } }: RequestEvent | Parameters<PageServerLoad>[0]) => {
	const key = readKey(searchParams.get('event'));
	return key && { ...key, which: readWhich(searchParams.get('which')) ?? ('one' as const) };
};

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'calendar');
	const { searchParams } = event.url;
	const { zone, known } = readTheirZone(event.cookies);
	const today = clockAt(new Date(), zone).day;
	const asked = readAsked(event);
	if (!asked) {
		const kind = EVENT_KINDS.find((one) => one === searchParams.get('kind'));
		// The hour is the team's until they choose another zone, so the day is too.
		const day = readDay(searchParams.get('day') ?? '') ?? clockAt(new Date(), TEAM_ZONE).day;
		return { zone, known, today, draft: newDraft(day, kind), changed: undefined };
	}
	const kept = await readEvent(await database(), person, asked);
	if (!kept?.may) error(404, 'No such event');
	return {
		zone,
		known,
		today,
		draft: draftOf(planFrom(kept, asked.on, asked.which)),
		changed: {
			key: keyOf(asked),
			which: kept.repeat ? asked.which : undefined,
			/** Only this one of many: it does not come back by itself. */
			alone: kept.alone || (kept.repeat !== null && asked.which === 'one'),
			mine: kept.who?.username === person.username
		}
	};
};

export const actions: Actions = {
	default: async (event) => {
		const person = allowed(event, 'calendar');
		const draft = readDraft(await event.request.formData());
		const read = planOf(draft);
		if ('wrong' in read) return fail(400, { draft, wrong: read.wrong });
		const asked = readAsked(event);
		const db = await database();
		const saved = asked
			? await changeEvent(db, person, asked, read.plan)
			: await addEvent(db, person, read.plan);
		if (!saved) return fail(409, { draft, wrong: 'gone' as const });
		redirect(303, `/calendar?event=${keyOf(saved)}`);
	}
};
