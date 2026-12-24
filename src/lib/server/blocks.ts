import {
	and,
	desc,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	lte,
	not,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Blocked, Blocking, BlockRow, ToBlock } from '../blocks.ts';
import { mayBlock } from '../moderation.ts';
import { UNDO_LASTS } from '../progress.ts';
import { isTeam, ROLES, type Role } from '../roles.ts';
import type { ActivityRow } from '../activity.ts';
import type { Database } from './db/index.ts';
import { block, comment, person, post } from './db/schema.ts';
import type { Person } from './sign-in/sessions.ts';
import { fingerprint } from './sign-in/secret.ts';
import { isFromTeam } from './signed.ts';

// Someone who only reads for a while (docs/SPEC.md, section 7.1). They stay signed in: they read why on
// top of every page, and can write to the team about it. Deleting the account does not end it.

const DAY = 24 * 60 * 60 * 1000;
/** One that is over is forgotten after a year. */
const KEPT = 365 * DAY;

type By = Pick<Person, 'id' | 'rights' | 'role'>;
/** What they wrote: a post, or a comment. */
export type Wrote = { post: number } | { comment: number };

const holds = (now: Date) =>
	and(isNull(block.endedAt), or(isNull(block.until), gt(block.until, now)));

/** To join it to a person: they have one at most. */
export const isTheirBlock = (now: Date) => and(eq(block.personId, person.id), holds(now));
/** The first one is never empty: Drizzle takes a joined row whose first column is for no row. */
export const blockColumns = { fault: block.fault, until: block.until, words: block.words };

/** It waits while they are of the team: what someone of the team may do is for the founders. */
export const countBlock = (role: Role, found: Blocked | null): Blocked | null =>
	isTeam(role) ? null : found;
const isNotTeam = inArray(
	person.role,
	ROLES.filter((role) => !isTeam(role))
);

const writer = {
	id: person.id,
	username: person.username,
	photo: person.photoId,
	role: person.role,
	avatarKey: person.avatarKey,
	post: { id: post.id, kind: post.kind, title: post.title }
};

/** Who wrote it, as long as they have an account, for whoever may block them. */
async function readWriter(db: Database, by: By, wrote: Wrote) {
	const [found] =
		'comment' in wrote
			? await db
					.select({ ...writer, byTeam: comment.byTeam })
					.from(comment)
					.innerJoin(post, eq(post.id, comment.postId))
					.innerJoin(person, eq(person.id, comment.authorId))
					.where(eq(comment.id, wrote.comment))
			: await db
					.select({ ...writer, byTeam: post.byTeam })
					.from(post)
					.innerJoin(person, eq(person.id, post.authorId))
					.where(eq(post.id, wrote.post));
	const about = found && { mine: found.id === by.id, fromTeam: isFromTeam(found) };
	return about && mayBlock(by, about) ? found : undefined;
}

/** By their account, or by their avatar for one whose account is gone. */
const isBlocked = async (db: Database, theirs: SQL | undefined, now: Date) =>
	(await db.$count(block, and(theirs, holds(now)))) > 0;

/** Whom the page is about. */
export async function readToBlock(
	db: Database,
	by: By,
	wrote: Wrote,
	now = new Date()
): Promise<ToBlock | undefined> {
	const found = await readWriter(db, by, wrote);
	if (!found) return undefined;
	const { id, username, photo, post } = found;
	const commentId = 'comment' in wrote ? wrote.comment : null;
	return {
		username,
		photo,
		post,
		commentId,
		already: await isBlocked(db, eq(block.personId, id), now)
	};
}

/** Blocks who wrote it. */
export async function blockWriter(
	db: Database,
	by: By,
	wrote: Wrote,
	{ fault, words, days }: Blocking,
	now = new Date()
): Promise<{ username: string; until: Date | null } | 'gone' | 'already'> {
	return db.transaction(async (step) => {
		const found = await readWriter(step, by, wrote);
		if (!found) return 'gone';
		const { id, username, avatarKey } = found;
		// Two moderators at the same time: the second one finds what the first one did.
		await step.select({ id: person.id }).from(person).where(eq(person.id, id)).for('update');
		if (await isBlocked(step, eq(block.personId, id), now)) return 'already';
		const until = days === 0 ? null : new Date(now.getTime() + days * DAY);
		await step.insert(block).values({
			personId: id,
			avatarHash: avatarKey && fingerprint(avatarKey),
			fault,
			words,
			until,
			byId: by.id,
			postId: found.post.id,
			commentId: 'comment' in wrote ? wrote.comment : undefined,
			createdAt: now
		});
		return { username, until };
	});
}

/** They write again. Nothing when it was over already. */
export async function unblock(
	db: Database,
	by: By,
	id: number,
	now = new Date()
): Promise<{ id: number; username: string | null } | undefined> {
	const [ended] = await db
		.update(block)
		.set({ endedAt: now, endedBy: by.id })
		.where(and(eq(block.id, id), holds(now)))
		.returning({ personId: block.personId });
	return ended && { id, username: await readName(db, ended.personId) };
}

/** Undo, for whoever ended it, as if they never did. */
export async function blockAgain(
	db: Database,
	by: By,
	id: number,
	now = new Date()
): Promise<{ username: string | null } | undefined> {
	return db.transaction(async (step) => {
		const [found] = await step
			.select({ personId: block.personId, avatarHash: block.avatarHash })
			.from(block)
			.where(
				and(
					eq(block.id, id),
					eq(block.endedBy, by.id),
					gt(block.endedAt, new Date(now.getTime() - UNDO_LASTS)),
					or(isNull(block.until), gt(block.until, now))
				)
			);
		if (!found) return undefined;
		const { personId, avatarHash } = found;
		if (personId) {
			await step
				.select({ id: person.id })
				.from(person)
				.where(eq(person.id, personId))
				.for('update');
		}
		const theirs = or(
			personId ? eq(block.personId, personId) : undefined,
			avatarHash ? eq(block.avatarHash, avatarHash) : undefined
		);
		// Another one took its place since.
		if (theirs && (await isBlocked(step, theirs, now))) return undefined;
		await step.update(block).set({ endedAt: null, endedBy: null }).where(eq(block.id, id));
		return { username: await readName(step, personId) };
	});
}

async function readName(db: Database, id: string | null): Promise<string | null> {
	if (!id) return null;
	const [found] = await db
		.select({ username: person.username })
		.from(person)
		.where(eq(person.id, id));
	return found?.username ?? null;
}

const moderator = alias(person, 'moderator');
/** Those of people who left are here too: only a moderator can end some of them. */
const isListed = (now: Date) => and(holds(now), or(isNull(block.personId), isNotTeam));

/** Everyone who is blocked, the last one first. */
export function readBlocks(db: Database, now = new Date()): Promise<BlockRow[]> {
	return db
		.select({
			id: block.id,
			...blockColumns,
			username: person.username,
			photo: person.photoId,
			by: moderator.username,
			createdAt: block.createdAt,
			post: { id: post.id, kind: post.kind, title: post.title },
			commentId: block.commentId
		})
		.from(block)
		.leftJoin(person, eq(person.id, block.personId))
		.leftJoin(moderator, eq(moderator.id, block.byId))
		.leftJoin(post, eq(post.id, block.postId))
		.where(isListed(now))
		.orderBy(desc(block.createdAt), desc(block.id));
}

export async function countBlocks(db: Database, now = new Date()): Promise<number> {
	const [found] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(block)
		.leftJoin(person, eq(person.id, block.personId))
		.where(isListed(now));
	return found?.count ?? 0;
}

/**
 * Those that are over: for a year with an account, and no longer without one. Whoever ended one has its
 * Undo all the same.
 */
export async function eraseOldBlocks(db: Pick<Database, 'delete'>, now: Date): Promise<void> {
	const ago = (time: number) => new Date(now.getTime() - time);
	const over = or(lte(block.endedAt, ago(UNDO_LASTS)), lte(block.until, now));
	const long = or(lte(block.endedAt, ago(KEPT)), lte(block.until, ago(KEPT)));
	await db.delete(block).where(or(and(isNull(block.personId), over), long));
}

/** An avatar signs in: what was decided about it before its account was deleted still counts. */
export async function findBlockAgain(
	step: Pick<Database, 'update' | 'delete'>,
	{ id, avatarKey }: { id: string; avatarKey: string },
	now: Date
): Promise<void> {
	await eraseOldBlocks(step, now);
	// One that was just ended is theirs too: Undo blocks them again.
	await step
		.update(block)
		.set({ personId: id })
		.where(and(eq(block.avatarHash, fingerprint(avatarKey)), isNull(block.personId)));
}

/** Someone deletes their account. One that holds stays without their name, the others go. */
export async function forgetBlocks(step: Database, me: string, now = new Date()): Promise<void> {
	await step.delete(block).where(and(eq(block.personId, me), not(sql`(${holds(now)})`)));
}

/** Those about someone, in what the hub has about them. */
export async function collectBlocks(db: Database, me: string) {
	const found = await db
		.select()
		.from(block)
		.where(eq(block.personId, me))
		.orderBy(block.createdAt, block.id);
	return found.map(({ fault, words, createdAt, until, endedAt }) => ({
		fault,
		words,
		from: createdAt,
		until,
		endedByTheTeamOn: endedAt
	}));
}

/** For the activity log: who was blocked, and who writes again because someone said so. */
export async function readBlocksDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const read = (is: 'blocked' | 'unblocked') => {
		const [at, by] =
			is === 'blocked' ? [block.createdAt, block.byId] : [block.endedAt, block.endedBy];
		return db
			.select({
				id: block.id,
				until: block.until,
				at,
				username: person.username,
				who: moderator.username
			})
			.from(block)
			.leftJoin(person, eq(person.id, block.personId))
			.leftJoin(moderator, eq(moderator.id, by))
			.where(isNotNull(at))
			.orderBy(desc(at), desc(block.id))
			.limit(rows)
			.then((found) =>
				found.flatMap(({ id, until, at, username, who }): ActivityRow[] => {
					if (!at) return [];
					const deed = is === 'blocked' ? { is, username, until } : { is, username };
					return [{ key: `${is} ${String(id)}`, who, at, deed }];
				})
			);
	};
	return (await Promise.all([read('blocked'), read('unblocked')])).flat();
}
