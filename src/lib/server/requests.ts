import {
	and,
	asc,
	count,
	desc,
	eq,
	gt,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lte,
	ne,
	not,
	notInArray,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { RequestNews } from '../bell.ts';
import type { PictureSize } from '../board.ts';
import { typed } from '../form.ts';
import {
	CLOSED_LASTS,
	MOST_OPEN,
	REOPEN_LASTS,
	type InboxPage,
	type InboxRow,
	type InboxSearch,
	type RequestPage,
	type RequestRow,
	type RequestState,
	type Topic
} from '../requests.ts';
import { can, rightsOf, ROLES, type Holder } from '../roles.ts';
import { plainText, readWritten } from '../writing/written.ts';
import { contains } from './board.ts';
import { readComment } from './comments.ts';
import type { Database } from './db/index.ts';
import { message, person, picture, request, requestRead } from './db/schema.ts';
import { HourlyLimit } from './limit.ts';
import { readChoices } from './members.ts';
import { readPictureRows, readPictures, savePictures, type ReadyPicture } from './pictures.ts';

// Private requests (docs/SPEC.md, section 9). Everything about them is read here and nowhere else, so
// that who may see what is said once: whoever wrote one, without the notes, and whoever answers for
// the team, but never about a request of their own.

/** Who asks, from which side. The page has checked that someone of the team has the right. */
export interface Party {
	id: string;
	team: boolean;
}

/** An old one that is still there is not shown any more. */
const isKept = (now: Date) =>
	or(isNull(request.closedAt), gt(request.closedAt, new Date(now.getTime() - CLOSED_LASTS)));

/** The requests someone may open. */
const openTo = ({ id, team }: Party, now: Date): SQL | undefined =>
	and(team ? ne(request.authorId, id) : eq(request.authorId, id), isKept(now));

/** Those that were closed a year ago go, with all that was said in them. */
async function eraseOld(db: Database, now: Date): Promise<void> {
	await db.delete(request).where(lte(request.closedAt, new Date(now.getTime() - CLOSED_LASTS)));
}

/** Messages one person writes to the team. The team answers as much as it wants. */
export const written = new HourlyLimit(30);

/** What someone wrote, with its pictures, or the first thing that is wrong with it. */
export async function readMessage(form: FormData, me: string) {
	const text = typed(form, 'body');
	const pictures = await readPictures(form, me);
	if ('why' in pictures) return { text, ...pictures };
	const read = readComment(text, pictures.added.length);
	return 'why' in read ? { text, ...read } : { body: read.body, pictures: pictures.added };
}

const holder = alias(person, 'holder');
/** The roles that answer for the team. */
async function readAnswering(db: Database) {
	const choices = await readChoices(db);
	return ROLES.filter((role) => rightsOf(role, choices).includes('requests'));
}
/** Someone who does not answer for the team any more has nothing: anyone can take what they had. */
const holds = async (db: Database) =>
	and(eq(holder.id, request.holderId), inArray(holder.role, await readAnswering(db)));

/** What a request was written about, and how it starts. */
export interface NewRequest {
	topic: Topic;
	subject: string;
	body: string;
}

const countOpen = (db: Database, me: string) =>
	db.$count(request, and(eq(request.authorId, me), isNull(request.closedAt)));

/** They have as many open as someone can. */
export const isFull = async (db: Database, me: string) => (await countOpen(db, me)) >= MOST_OPEN;

/** Writes to the team. Gives the number of the request, or nothing when too many are open. */
export async function openRequest(
	db: Database,
	me: string,
	{ topic, subject, body }: NewRequest,
	pictures: ReadyPicture[] = [],
	now = new Date()
): Promise<number | undefined> {
	return db.transaction(async (step) => {
		await eraseOld(step, now);
		// One at a time for each person, so that two sent together do not both find room.
		await step.select({ id: person.id }).from(person).where(eq(person.id, me)).for('update');
		if (await isFull(step, me)) return undefined;
		const [made] = await step
			.insert(request)
			.values({ topic, subject, authorId: me, createdAt: now })
			.returning({ id: request.id });
		if (!made) throw new Error('The request was not kept');
		await write(step, { id: me, team: false }, made.id, { body }, pictures, now);
		return made.id;
	});
}

interface Said {
	body: string;
	/** For the team only. */
	note?: boolean;
}

async function write(
	db: Database,
	{ id: authorId, team }: Party,
	requestId: number,
	{ body, note = false }: Said,
	pictures: ReadyPicture[],
	now: Date
): Promise<void> {
	const [added] = await db
		.insert(message)
		.values({
			requestId,
			authorId,
			fromTeam: team,
			note: team && note,
			body,
			createdAt: now
		})
		.returning({ id: message.id });
	if (added) await savePictures(db, { messageId: added.id }, pictures);
}

/**
 * Goes on with a request. The first answer takes one that nobody has, and what is said in a request
 * that was closed meanwhile opens it again. "closed" when it is too late for that, "gone" when it is
 * not theirs to open.
 */
export async function say(
	db: Database,
	party: Party,
	id: number,
	said: Said,
	pictures: ReadyPicture[] = [],
	now = new Date()
): Promise<'done' | 'closed' | 'gone'> {
	await eraseOld(db, now);
	return db.transaction(async (step) => {
		const [found] = await step
			.select({ closedAt: request.closedAt, holder: holder.id })
			.from(request)
			.leftJoin(holder, await holds(step))
			.where(and(eq(request.id, id), openTo(party, now)))
			.for('update', { of: request });
		if (!found) return 'gone';
		const { closedAt } = found;
		if (closedAt && !party.team && !mayReopen(closedAt, now)) return 'closed';
		await write(step, party, id, said, pictures, now);
		if (said.note) return 'done';
		await step
			.update(request)
			.set({
				closedAt: null,
				solved: false,
				...(party.team && !found.holder && { holderId: party.id, takenAt: now })
			})
			.where(eq(request.id, id));
		return 'done';
	});
}

/** Whoever wrote it has 30 days to open it again. */
const mayReopen = (closedAt: Date, now: Date) => closedAt.getTime() + REOPEN_LASTS > now.getTime();

/** Changes a request. False when it is not possible any more, or never was. */
async function change(
	db: Database,
	party: Party,
	id: number,
	to: Partial<typeof request.$inferInsert>,
	when: SQL | undefined,
	now: Date
): Promise<boolean> {
	const done = await db
		.update(request)
		.set(to)
		.where(and(eq(request.id, id), openTo(party, now), when))
		.returning({ id: request.id });
	return done.length > 0;
}

/** It is over. */
export async function closeRequest(
	db: Database,
	party: Party,
	id: number,
	now = new Date()
): Promise<boolean> {
	await eraseOld(db, now);
	const to = { closedAt: now, solved: !party.team };
	return change(db, party, id, to, isNull(request.closedAt), now);
}

/** It is not over. The team can say so as long as it is kept. */
export function reopenRequest(
	db: Database,
	party: Party,
	id: number,
	now = new Date()
): Promise<boolean> {
	const when = party.team
		? isNotNull(request.closedAt)
		: gt(request.closedAt, new Date(now.getTime() - REOPEN_LASTS));
	return change(db, party, id, { closedAt: null, solved: false }, when, now);
}

/** "I'll take it". `over`: they saw that someone else has it. */
export async function takeRequest(
	db: Database,
	me: string,
	id: number,
	over = false,
	now = new Date()
): Promise<boolean> {
	const others = db
		.select({ id: person.id })
		.from(person)
		.where(and(ne(person.id, me), inArray(person.role, await readAnswering(db))));
	const free = over
		? undefined
		: or(isNull(request.holderId), notInArray(request.holderId, others));
	const to = { holderId: me, takenAt: now };
	return change(db, { id: me, team: true }, id, to, and(isNull(request.closedAt), free), now);
}

/** Leaves it for someone else of the team. */
export function leaveRequest(
	db: Database,
	me: string,
	id: number,
	now = new Date()
): Promise<boolean> {
	const to = { holderId: null, takenAt: null };
	return change(db, { id: me, team: true }, id, to, eq(request.holderId, me), now);
}

export function setTopic(
	db: Database,
	me: string,
	id: number,
	topic: Topic,
	now = new Date()
): Promise<boolean> {
	return change(db, { id: me, team: true }, id, { topic }, undefined, now);
}

const EXCERPT = 160;

/** What was said last in each request. The notes do not count: they answer nobody. */
const lastSaid = (db: Database) =>
	db
		.select({
			fromTeam: message.fromTeam,
			// Enough to fill the line once the signs of the formatting are gone.
			body: sql<string>`left(${message.body}, ${sql.raw(String(3 * EXCERPT))})`.as('body'),
			createdAt: message.createdAt
		})
		.from(message)
		.where(and(eq(message.requestId, request.id), not(message.note)))
		.orderBy(desc(message.createdAt), desc(message.id))
		.limit(1)
		.as('last');
type Last = ReturnType<typeof lastSaid>;

const stateOf = (closedAt: Date | null, answered: boolean): RequestState =>
	closedAt ? 'closed' : answered ? 'answered' : 'waiting';

async function readRows(
	db: Database,
	me: string,
	where: SQL | undefined,
	order: (last: Last) => SQL[],
	rows?: number
): Promise<InboxRow[]> {
	const last = lastSaid(db);
	const found = db
		.select({
			id: request.id,
			topic: request.topic,
			subject: request.subject,
			closedAt: request.closedAt,
			author: person.username,
			holder: { id: holder.id, username: holder.username },
			last: { fromTeam: last.fromTeam, body: last.body, at: last.createdAt }
		})
		.from(request)
		.innerJoinLateral(last, sql`true`)
		.innerJoin(person, eq(person.id, request.authorId))
		.leftJoin(holder, await holds(db))
		.where(where)
		.orderBy(...order(last), desc(request.id));
	return (await (rows ? found.limit(rows) : found)).map((row) => ({
		id: row.id,
		topic: row.topic,
		subject: row.subject,
		excerpt: plainText(row.last.body).slice(0, EXCERPT),
		state: stateOf(row.closedAt, row.last.fromTeam),
		at: row.closedAt ?? row.last.at,
		author: row.author,
		holder: row.holder && { username: row.holder.username, mine: row.holder.id === me }
	}));
}

/** What someone wrote to the team: the open ones first, then the last that changed. */
export async function readMyRequests(
	db: Database,
	me: string,
	now = new Date()
): Promise<RequestRow[]> {
	const found = await readRows(db, me, openTo({ id: me, team: false }, now), (last) => [
		sql`${request.closedAt} is not null`,
		desc(sql`coalesce(${request.closedAt}, ${last.createdAt})`)
	]);
	return found.map(({ id, topic, subject, excerpt, state, at }) => ({
		id,
		topic,
		subject,
		excerpt,
		state,
		at
	}));
}

/**
 * The inbox. What waits for the team comes first, the one that waits since the longest on top; then
 * what is answered, the newest first.
 */
export async function readInbox(
	db: Database,
	me: string,
	{ text, show, rows }: InboxSearch,
	now = new Date()
): Promise<{ requests: InboxRow[]; more: boolean }> {
	const shown = {
		open: isNull(request.closedAt),
		mine: and(isNull(request.closedAt), eq(request.holderId, me)),
		closed: isNotNull(request.closedAt)
	}[show];
	// "Nova Wren" is nova.wren.
	const name = text.toLowerCase().replace(/\s+/g, '.');
	const found = await readRows(
		db,
		me,
		and(
			openTo({ id: me, team: true }, now),
			shown,
			text
				? or(ilike(request.subject, contains(text)), ilike(person.username, contains(name)))
				: undefined
		),
		(last) =>
			show === 'closed'
				? [desc(request.closedAt)]
				: [
						sql`${last.fromTeam}`,
						sql`case when not ${last.fromTeam} then ${last.createdAt} end`,
						desc(last.createdAt)
					],
		rows + 1
	);
	return { requests: found.slice(0, rows), more: found.length > rows };
}

/** How many wait for this person, for the header: what someone else has waits for them. */
export async function countForTeam(db: Database, me: string): Promise<number> {
	const last = lastSaid(db);
	const [found] = await db
		.select({ waiting: count() })
		.from(request)
		.innerJoinLateral(last, sql`true`)
		.leftJoin(holder, await holds(db))
		.where(
			and(
				ne(request.authorId, me),
				isNull(request.closedAt),
				not(last.fromTeam),
				or(isNull(holder.id), eq(holder.id, me))
			)
		);
	return found?.waiting ?? 0;
}

/** The conversation, as this side of it may see it. */
async function readConversation(db: Database, party: Party, id: number, now: Date) {
	const [found] = await db
		.select({
			request,
			author: person.username,
			holder: { id: holder.id, username: holder.username }
		})
		.from(request)
		.innerJoin(person, eq(person.id, request.authorId))
		.leftJoin(holder, await holds(db))
		.where(and(eq(request.id, id), openTo(party, now)));
	if (!found) return undefined;
	const said = await db
		.select({ message, author: person.username, photo: person.photoId })
		.from(message)
		.leftJoin(person, eq(person.id, message.authorId))
		.where(and(eq(message.requestId, id), party.team ? undefined : not(message.note)))
		.orderBy(asc(message.createdAt), asc(message.id));
	const ids = said.map((one) => one.message.id);
	const pictures = await readPictureRows(db, inArray(picture.messageId, ids));

	const { topic, subject, closedAt, solved } = found.request;
	const last = said.findLast((one) => !one.message.note);
	const page: RequestPage = {
		id,
		topic,
		subject,
		state: stateOf(closedAt, last?.message.fromTeam ?? false),
		closed: closedAt
			? {
					at: closedAt,
					solved,
					until: mayReopen(closedAt, now) ? new Date(closedAt.getTime() + REOPEN_LASTS) : undefined
				}
			: undefined,
		messages: said.map(({ message: one, author, photo }) => ({
			id: one.id,
			author,
			photo,
			fromTeam: one.fromTeam,
			note: one.note,
			mine: one.authorId === party.id,
			written: readWritten(one.body),
			pictures: pictures.filter((each) => each.messageId === one.id),
			createdAt: one.createdAt
		}))
	};
	return {
		page,
		author: found.author,
		holder: found.holder && {
			username: found.holder.username,
			mine: found.holder.id === party.id
		}
	};
}

/** One of theirs, for whoever wrote it. */
export async function readMyRequest(
	db: Database,
	me: string,
	id: number,
	now = new Date()
): Promise<RequestPage | undefined> {
	return (await readConversation(db, { id: me, team: false }, id, now))?.page;
}

/** One of the inbox, with the notes. */
export async function readForTeam(
	db: Database,
	me: string,
	id: number,
	now = new Date()
): Promise<InboxPage | undefined> {
	const found = await readConversation(db, { id: me, team: true }, id, now);
	return found && { ...found.page, author: found.author, holder: found.holder };
}

/** Someone, with what their role opens. */
type Reader = Holder & { id: string };

/** A picture said in private: for whoever may read what it is in. */
export async function readRequestPicture(
	db: Database,
	id: string,
	size: PictureSize,
	{ id: me, rights }: Reader,
	now = new Date()
): Promise<Uint8Array | undefined> {
	const [found] = await db
		.select({ file: picture[size] })
		.from(picture)
		.innerJoin(message, eq(message.id, picture.messageId))
		.innerJoin(request, eq(request.id, message.requestId))
		.where(
			and(
				eq(picture.id, id),
				or(
					and(openTo({ id: me, team: false }, now), not(message.note)),
					can({ rights }, 'requests') ? openTo({ id: me, team: true }, now) : undefined
				)
			)
		);
	return found?.file;
}

const reader = alias(person, 'reader');
const isUnread = sql<boolean>`${message.createdAt} > greatest(${requestRead.at}, ${reader.allReadAt}, '-infinity')`;

/**
 * What the bell says of requests, one line for each: the team answered, for whoever wrote it; whoever
 * wrote it replied, for who has it. Like the rest of the bell, it is read from what is there. With
 * `between`, only what came between two moments and was not read since.
 */
export async function readRequestNews(
	db: Database,
	{ id: me, rights }: Reader,
	between?: { after: Date; until: Date },
	now = new Date()
): Promise<RequestNews[]> {
	const answered = and(eq(request.authorId, me), message.fromTeam, not(message.note));
	const replied = and(
		eq(request.holderId, me),
		not(message.fromTeam),
		gt(message.createdAt, request.takenAt)
	);
	const found = await db
		.selectDistinctOn([request.id], {
			id: request.id,
			title: request.subject,
			by: person.username,
			fromTeam: message.fromTeam,
			at: message.createdAt,
			unread: isUnread
		})
		.from(message)
		.innerJoin(request, eq(request.id, message.requestId))
		.innerJoin(person, eq(person.id, request.authorId))
		.innerJoin(reader, eq(reader.id, me))
		.leftJoin(requestRead, and(eq(requestRead.requestId, request.id), eq(requestRead.personId, me)))
		.where(
			and(
				// Someone who does not answer for the team any more hears nothing of what they had.
				or(answered, can({ rights }, 'requests') ? replied : undefined),
				isKept(now),
				...(between
					? [isUnread, gt(message.createdAt, between.after), lte(message.createdAt, between.until)]
					: [])
			)
		)
		.orderBy(request.id, desc(message.createdAt));
	return found
		.map(({ fromTeam, ...one }) => ({
			...one,
			kind: 'request' as const,
			what: fromTeam ? ('answered' as const) : ('replied' as const)
		}))
		.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** They read that request, as it was then. */
export async function markRequestRead(
	db: Database,
	personId: string,
	requestId: number,
	at: Date
): Promise<void> {
	if ((await db.$count(request, eq(request.id, requestId))) === 0) return;
	await db
		.insert(requestRead)
		.values({ requestId, personId, at })
		.onConflictDoUpdate({
			target: [requestRead.requestId, requestRead.personId],
			// A page left open since yesterday takes nothing back.
			set: { at: sql`greatest(${requestRead.at}, excluded.at)` }
		});
}

/**
 * What someone wrote to the team and what it answered, for them to keep. Nobody of the team is named,
 * and nothing says that there are notes.
 */
export async function collectRequests(db: Database, me: string, site: string, now = new Date()) {
	const theirs = openTo({ id: me, team: false }, now);
	const [requests, said, pictures] = await Promise.all([
		db.select().from(request).where(theirs).orderBy(asc(request.id)),
		db
			.select({ message })
			.from(message)
			.innerJoin(request, eq(request.id, message.requestId))
			.where(and(theirs, not(message.note)))
			.orderBy(asc(message.createdAt), asc(message.id)),
		db
			.select({ id: picture.id, messageId: picture.messageId })
			.from(picture)
			.innerJoin(message, eq(message.id, picture.messageId))
			.innerJoin(request, eq(request.id, message.requestId))
			.where(and(theirs, not(message.note)))
			.orderBy(asc(picture.place))
	]);
	return requests.map(({ id, topic, subject, closedAt }) => ({
		about: topic,
		subject,
		address: `${site}/requests/${String(id)}`,
		closedOn: closedAt,
		messages: said
			.filter(({ message: one }) => one.requestId === id)
			.map(({ message: one }) => ({
				from: one.fromTeam ? 'The Aurora team' : 'You',
				writtenOn: one.createdAt,
				body: one.body,
				pictures: pictures
					.filter((each) => each.messageId === one.id)
					.map((each) => `${site}/pictures/${each.id}/large`)
			}))
	}));
}
