import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import {
	happeningsOf,
	nextOf,
	planFrom,
	reminderOf,
	REMINDS,
	type Happening,
	type Kept,
	type Plan,
	type Reminder,
	type Which
} from '../calendar.ts';
import { clockAt, instantOf, plusDays } from '../days.ts';
import type { Locale } from '../i18n/index.ts';
import { UNDO_LASTS } from '../progress.ts';
import { before, daysOf, isSame, shiftOf } from '../repeat.ts';
import { can, isTeam, leads, rightsOf, ROLES, type Role } from '../roles.ts';
import { keepChange } from './activity.ts';
import type { Database } from './db/index.ts';
import { calendarEvent, calendarLink, person } from './db/schema.ts';
import { readChoices } from './members.ts';
import { fingerprint, newSecret } from './sign-in/secret.ts';

// The team calendar (docs/SPEC.md, section 7.8). Everyone who opens it can add an event, and change or
// remove their own. The project manager and the founders change any.

interface Me {
	id: string;
	role: Role;
}

type Row = typeof calendarEvent.$inferSelect;

/** The days away of someone who left the team are nobody's business. */
const isOfTheTeam = or(ne(calendarEvent.kind, 'away'), inArray(person.role, ROLES.filter(isTeam)));
const mayChange = (me: Me, { personId }: Pick<Row, 'personId'>) =>
	leads(me.role) || personId === me.id;

const columns = {
	event: calendarEvent,
	who: { username: person.username, photo: person.photoId }
};

const keptOf = (me: Me, { event, who }: { event: Row; who: Kept['who'] }): Kept => {
	const { id, kind, title, text, day, time, minutes, days, zone, repeat, skipped } = event;
	const plan = { kind, title, text, day, time, minutes, days, zone, repeat };
	return { id, ...plan, skipped, who, may: mayChange(me, event) };
};

/** What there is from one day to another, both included, for someone in that time zone. */
export async function readCalendar(
	db: Database,
	me: Me,
	from: string,
	to: string,
	zone: string
): Promise<Happening[]> {
	const found = await db
		.select(columns)
		.from(calendarEvent)
		.leftJoin(person, eq(person.id, calendarEvent.personId))
		.where(
			and(
				isNull(calendarEvent.removedAt),
				isOfTheTeam,
				// A day somewhere can be the one before or after elsewhere.
				lte(calendarEvent.day, plusDays(to, 1)),
				or(
					isNotNull(calendarEvent.repeat),
					gte(sql`${calendarEvent.day} + ${calendarEvent.days}`, plusDays(from, -1))
				)
			)
		)
		.orderBy(asc(calendarEvent.id));
	return happeningsOf(
		found.map((one) => keptOf(me, one)),
		from,
		to,
		zone
	);
}

/** The releases from one day to another, for what follows from them: nobody asks. */
export async function readReleases(
	db: Database,
	from: string,
	to: string,
	zone: string
): Promise<Happening[]> {
	const all = await readCalendar(db, { id: '', role: 'resident' }, from, to, zone);
	return all.filter(({ kind }) => kind === 'release');
}

/** What the bar on top reminds of. */
export async function readNext(
	db: Database,
	me: Me,
	zone: string,
	now = new Date()
): Promise<Reminder | undefined> {
	const { day } = clockAt(now, zone);
	const next = nextOf(await readCalendar(db, me, day, plusDays(day, REMINDS), zone), now);
	return next && reminderOf(next, day, now);
}

const comesOn = ({ day, repeat, skipped }: Row, on: string) =>
	daysOf(day, repeat, on, on).length > 0 && !skipped.includes(on);

/** An event that is there on that day. */
export async function readEvent(
	db: Database,
	me: Me,
	{ id, on }: { id: number; on: string }
): Promise<(Kept & { alone: boolean }) | undefined> {
	const [found] = await db
		.select(columns)
		.from(calendarEvent)
		.leftJoin(person, eq(person.id, calendarEvent.personId))
		.where(and(eq(calendarEvent.id, id), isNull(calendarEvent.removedAt), isOfTheTeam));
	if (!found || !comesOn(found.event, on)) return undefined;
	return { ...keptOf(me, found), alone: found.event.partOf !== null };
}

/** One of its days, and how much of it is meant. */
export interface Asked {
	id: number;
	on: string;
	which: Which;
}

/** Holds the event until all is written, when it is there and theirs to change. */
async function hold(db: Database, me: Me, { id, on }: Asked): Promise<Row | undefined> {
	const [row] = await db
		.select()
		.from(calendarEvent)
		.where(and(eq(calendarEvent.id, id), isNull(calendarEvent.removedAt)))
		.for('update');
	return row && mayChange(me, row) && comesOn(row, on) ? row : undefined;
}

/** How much of it is really meant: from its first day on, it is all of it. */
const meant = ({ day, repeat }: Row, { on, which }: Asked): Which =>
	!repeat || (which === 'next' && on === day) ? 'all' : which;

/** Aurora comes out: the activity log says when it was decided, moved or taken away. */
async function keepRelease(
	db: Database,
	me: Me,
	was: Plan | undefined,
	is: Plan | undefined,
	now: Date
): Promise<void> {
	const say = (plan: Plan | undefined) =>
		plan?.kind === 'release'
			? instantOf(plan.day, plan.time ?? '00:00', plan.zone).toISOString()
			: '';
	const [before, after] = [say(was), say(is)];
	if (before === after && (before === '' || isSame(was?.repeat, is?.repeat))) return;
	const name = (after ? is : was)?.repeat ? 'many' : 'one';
	await keepChange(db, me, { what: 'release', name, before, after }, now);
}

/** Its days that were changed alone, from that one on. */
const daysOfItsOwn = (id: number, from = '') =>
	and(eq(calendarEvent.partOf, id), from ? gte(calendarEvent.insteadOf, from) : undefined);

/** Adds an event. */
export async function addEvent(
	db: Database,
	me: Me,
	plan: Plan,
	now = new Date()
): Promise<{ id: number; on: string }> {
	return db.transaction(async (step) => {
		const [added] = await step
			.insert(calendarEvent)
			.values({ ...plan, personId: me.id, createdAt: now })
			.returning({ id: calendarEvent.id });
		if (!added) throw new Error('The event was not kept');
		await keepRelease(step, me, undefined, plan, now);
		return { id: added.id, on: plan.day };
	});
}

/** Changes one, and says which one it is now. Nothing when it is not there any more, or not theirs. */
export async function changeEvent(
	db: Database,
	me: Me,
	asked: Asked,
	plan: Plan,
	now = new Date()
): Promise<{ id: number; on: string } | undefined> {
	return db.transaction(async (step) => {
		const row = await hold(step, me, asked);
		if (!row) return undefined;
		// A day away is one's own: nobody sends someone else away.
		if (plan.kind === 'away' && row.kind !== 'away' && row.personId !== me.id) return undefined;
		const { id, on } = asked;
		const which = meant(row, asked);
		const was = planFrom(row, on, which);
		const one = which === 'one' || row.partOf !== null ? { ...plan, repeat: null } : plan;
		await keepRelease(step, me, was, one, now);

		// The days that were taken away move with the others.
		const shift = shiftOf(was.day, one.day);
		const moved = row.skipped.filter((day) => day >= was.day).map((day) => plusDays(day, shift));
		const insteadOf = sql`${calendarEvent.insteadOf} + ${shift}::int`;
		if (which === 'all') {
			await step
				.update(calendarEvent)
				.set({ ...one, skipped: moved })
				.where(eq(calendarEvent.id, id));
			await step.update(calendarEvent).set({ insteadOf }).where(daysOfItsOwn(id));
			return { id, on: comesOn({ ...row, ...one, skipped: moved }, on) ? on : one.day };
		}

		const own = { ...one, personId: row.personId, createdAt: now };
		const [added] = await step
			.insert(calendarEvent)
			.values(which === 'one' ? { ...own, partOf: id, insteadOf: on } : { ...own, skipped: moved })
			.returning({ id: calendarEvent.id });
		if (!added) throw new Error('The event was not kept');
		if (which === 'one') await skip(step, row, on);
		else {
			await cut(step, row, on);
			await step
				.update(calendarEvent)
				.set({ insteadOf, partOf: added.id })
				.where(daysOfItsOwn(id, on));
		}
		return { id: added.id, on: one.day };
	});
}

async function skip(db: Database, { id, skipped }: Row, on: string): Promise<void> {
	await db
		.update(calendarEvent)
		.set({ skipped: [...skipped, on] })
		.where(eq(calendarEvent.id, id));
}

/** It ends before that day. */
async function cut(db: Database, { id, repeat, skipped }: Row, on: string): Promise<void> {
	await db
		.update(calendarEvent)
		.set({
			repeat: repeat && before(repeat, on),
			skipped: skipped.filter((day) => day < on)
		})
		.where(eq(calendarEvent.id, id));
}

/** What was removed, for Undo: with how it ended, and its days that were taken away before. */
export interface Removed extends Asked {
	at: Date;
	until: string | null;
	times: number | null;
	skipped: string[];
}

/** Nobody can take them back any more. */
export async function eraseRemovedEvents(db: Database, now: Date): Promise<void> {
	const late = new Date(now.getTime() - UNDO_LASTS);
	await db.delete(calendarEvent).where(lt(calendarEvent.removedAt, late));
}

export async function removeEvent(
	db: Database,
	me: Me,
	asked: Asked,
	now = new Date()
): Promise<Removed | undefined> {
	return db.transaction(async (step) => {
		const row = await hold(step, me, asked);
		if (!row) return undefined;
		const { id, on } = asked;
		const which = meant(row, asked);
		await keepRelease(step, me, planFrom(row, on, which), undefined, now);

		await eraseRemovedEvents(step, now);
		const gone = step.update(calendarEvent).set({ removedAt: now });
		const there = isNull(calendarEvent.removedAt);
		if (which === 'one') await skip(step, row, on);
		else if (which === 'next') {
			await cut(step, row, on);
			await gone.where(and(there, daysOfItsOwn(id, on)));
		} else await gone.where(and(there, or(eq(calendarEvent.id, id), daysOfItsOwn(id))));
		const { until = null, times = null } = row.repeat ?? {};
		const skipped = which === 'next' ? row.skipped.filter((day) => day >= on) : [];
		return { id, on, which, at: now, until, times, skipped };
	});
}

/** Puts back what was just removed. False when something else happened to it meanwhile. */
export async function undoRemoval(
	db: Database,
	me: Me,
	{ id, on, which, at, until, times, skipped }: Removed,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const [row] = await step
			.select()
			.from(calendarEvent)
			.where(eq(calendarEvent.id, id))
			.for('update');
		if (!row || !mayChange(me, row)) return false;
		const back = step.update(calendarEvent).set({ removedAt: null });
		const then = eq(calendarEvent.removedAt, at);
		if (which === 'all') {
			if (row.removedAt?.getTime() !== at.getTime()) return false;
			await back.where(and(then, or(eq(calendarEvent.id, id), daysOfItsOwn(id))));
			await keepRelease(step, me, undefined, row, now);
			return true;
		}
		if (row.removedAt || !row.repeat) return false;
		if (which === 'one') {
			const own = await step.$count(
				calendarEvent,
				and(eq(calendarEvent.insteadOf, on), daysOfItsOwn(id))
			);
			if (own > 0 || !row.skipped.includes(on)) return false;
			await step
				.update(calendarEvent)
				.set({ skipped: row.skipped.filter((day) => day !== on) })
				.where(eq(calendarEvent.id, id));
			await keepRelease(step, me, undefined, planFrom(row, on, 'one'), now);
			return true;
		}
		if (row.repeat.until !== plusDays(on, -1)) return false;
		const repeat = { ...row.repeat, until, times };
		await step
			.update(calendarEvent)
			.set({ repeat, skipped: [...row.skipped, ...skipped] })
			.where(eq(calendarEvent.id, id));
		await back.where(and(then, daysOfItsOwn(id, on)));
		await keepRelease(step, me, undefined, planFrom({ ...row, repeat }, on, 'next'), now);
		return true;
	});
}

// Someone's own calendar app reads the events at a private address. Like a session, it is random, and
// the database only has its fingerprint: it is shown once, when it is made.

export async function makeLink(
	db: Database,
	me: { id: string },
	locale: Locale,
	now = new Date()
): Promise<string> {
	const secret = newSecret();
	const next = { fingerprint: fingerprint(secret), locale, createdAt: now };
	await db
		.insert(calendarLink)
		.values({ personId: me.id, ...next })
		.onConflictDoUpdate({ target: calendarLink.personId, set: next });
	return secret;
}

export async function hasLink(db: Database, me: { id: string }): Promise<boolean> {
	return (await db.$count(calendarLink, eq(calendarLink.personId, me.id))) > 0;
}

export async function stopLink(db: Database, me: { id: string }): Promise<void> {
	await db.delete(calendarLink).where(eq(calendarLink.personId, me.id));
}

/** Whose address this is, while their role opens the calendar. */
export async function readLink(
	db: Database,
	secret: string
): Promise<(Me & { locale: Locale }) | undefined> {
	const [[found], choices] = await Promise.all([
		db
			.select({ id: person.id, role: person.role, locale: calendarLink.locale })
			.from(calendarLink)
			.innerJoin(person, eq(person.id, calendarLink.personId))
			.where(eq(calendarLink.fingerprint, fingerprint(secret))),
		readChoices(db)
	]);
	return found && can({ rights: rightsOf(found.role, choices) }, 'calendar') ? found : undefined;
}

/** Their events, in what the hub has about them. */
export async function collectEvents(db: Database, me: string) {
	const found = await db
		.select()
		.from(calendarEvent)
		.where(and(eq(calendarEvent.personId, me), isNull(calendarEvent.removedAt)))
		.orderBy(asc(calendarEvent.id));
	return found.map(({ kind, title, text, day, days, time, zone, repeat, createdAt }) => ({
		kind,
		title,
		text,
		day,
		days,
		time,
		timeZone: zone,
		repeat,
		madeOn: createdAt
	}));
}
