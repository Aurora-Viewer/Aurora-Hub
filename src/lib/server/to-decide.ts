import {
	and,
	asc,
	desc,
	eq,
	exists,
	gt,
	gte,
	inArray,
	isNotNull,
	isNull,
	not,
	or,
	sql
} from 'drizzle-orm';
import { mayHide } from '../moderation.ts';
import { isSaid, isShown, votesOf } from './board.ts';
import type { Database } from './db/index.ts';
import { aiLook, comment, decision, issue, person, picture, post, vote } from './db/schema.ts';
import { readPlace } from './github/connection.ts';
import { isOrWillBeOpen } from './github/issues.ts';
import { readSettings } from './settings.ts';
import type { Person } from './sign-in/sessions.ts';
import { isFromTeam } from './signed.ts';

// What the moderation queue asks about posts (docs/SPEC.md, sections 5.6, 5.7 and 6): what the AI saw,
// then what whoever decides about posts has to say.

interface ToDecide {
	id: number;
	title: string;
}

/** A post that everyone sees, with what an answer about it needs. */
export async function readNamed(db: Database, id: number) {
	const [found] = await db
		.select({ id: post.id, kind: post.kind, title: post.title, status: post.status })
		.from(post)
		.where(and(eq(post.id, id), isShown));
	return found;
}

/**
 * The AI says that it may be spam. Never a post that a person already published or kept, as long as its
 * author did not change it since, nor one that this person may not hide.
 */
export async function readSpam(
	db: Database,
	who: Pick<Person, 'id' | 'rights' | 'role'>
): Promise<(ToDecide & { why: string })[]> {
	const judged = and(
		eq(decision.postId, post.id),
		inArray(decision.what, ['publish', 'not-spam']),
		isNull(decision.undoneAt),
		or(isNull(post.editedAt), gt(decision.createdAt, post.editedAt))
	);
	const found = await db
		.select({
			id: post.id,
			title: post.title,
			why: sql<string>`${aiLook.spam}`,
			authorId: post.authorId,
			role: person.role,
			byTeam: post.byTeam
		})
		.from(aiLook)
		.innerJoin(post, eq(post.id, aiLook.postId))
		.leftJoin(person, eq(person.id, post.authorId))
		.where(
			and(
				isShown,
				isNotNull(aiLook.spam),
				not(exists(db.select({ id: decision.id }).from(decision).where(judged)))
			)
		)
		.orderBy(asc(post.id));
	return found
		.filter((one) => mayHide(who, { mine: one.authorId === who.id, fromTeam: isFromTeam(one) }))
		.map(({ id, title, why }) => ({ id, title, why }));
}

/**
 * The AI says that a picture looks like one for adults, and nobody said that it is not. A post that was
 * merged has its pictures in a comment of the other one.
 */
export function readLooksAdult(db: Database): Promise<(ToDecide & { pictureId: string })[]> {
	const judged = and(
		eq(decision.pictureId, picture.id),
		eq(decision.what, 'not-adult'),
		isNull(decision.undoneAt)
	);
	return db
		.select({ id: post.id, title: post.title, pictureId: picture.id })
		.from(picture)
		.leftJoin(comment, eq(comment.id, picture.commentId))
		.innerJoin(post, eq(post.id, sql`coalesce(${picture.postId}, ${comment.postId})`))
		.where(
			and(
				picture.looksAdult,
				eq(picture.adult, false),
				isShown,
				isSaid,
				not(exists(db.select({ id: decision.id }).from(decision).where(judged)))
			)
		)
		.orderBy(asc(post.id), asc(picture.place));
}

/** Someone closed its issue on GitHub, and the residents were not told that it will not be done. */
export function readUnexplained(db: Database): Promise<ToDecide[]> {
	return db
		.select({ id: post.id, title: post.title })
		.from(post)
		.innerJoin(issue, eq(issue.postId, post.id))
		.where(
			and(isShown, inArray(post.status, ['new', 'review', 'planned', 'working']), issue.unexplained)
		)
		.orderBy(asc(issue.createdAt), asc(post.id));
}

/**
 * As many residents want it as the founders ask for, and nobody said yes or no yet. The one with the
 * most votes comes first. After "Not yet", it takes as many votes again: those it had on the board it
 * came from are not new, but those of a post that was merged into it since are.
 */
export async function readReady(db: Database): Promise<ToDecide[]> {
	if (!(await readPlace(db))) return [];
	const { 'votes-ready': enough } = await readSettings(db);
	const putOff = db
		.select({
			postId: decision.postId,
			at: sql<Date>`max(${decision.createdAt})`.as('at')
		})
		.from(decision)
		.where(and(eq(decision.what, 'not-yet'), isNull(decision.undoneAt)))
		.groupBy(decision.postId)
		.as('put_off');
	const came = and(eq(vote.postId, post.id), gt(vote.createdAt, putOff.at));
	const joined = and(
		eq(decision.what, 'merge'),
		eq(decision.otherId, post.id),
		isNull(decision.undoneAt),
		gt(decision.createdAt, putOff.at)
	);
	const votes = sql`case when ${isNull(putOff.at)} then ${votesOf()} else (
		(select count(*) from ${vote} where ${came})
		+ (select coalesce(sum(gone.old_votes), 0)
			from ${decision} join ${post} as gone on gone.id = ${decision.postId}
			where ${joined})
	) end`;
	return db
		.select({ id: post.id, title: post.title })
		.from(post)
		.leftJoin(putOff, eq(putOff.postId, post.id))
		.leftJoin(issue, eq(issue.postId, post.id))
		.where(
			and(
				isShown,
				inArray(post.status, ['new', 'review']),
				not(sql`coalesce(${isOrWillBeOpen}, false)`),
				gte(votes, enough)
			)
		)
		.orderBy(desc(votes), asc(post.id));
}
