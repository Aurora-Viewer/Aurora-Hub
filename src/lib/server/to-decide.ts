import { and, asc, count, desc, eq, gt, inArray, isNull, not, sql } from 'drizzle-orm';
import { isShown } from './board.ts';
import type { Database } from './db/index.ts';
import { decision, issue, post, vote } from './db/schema.ts';
import { readPlace } from './github/connection.ts';
import { isOrWillBeOpen } from './github/issues.ts';
import { readSettings } from './settings.ts';

// What the moderation queue asks whoever decides about posts (docs/SPEC.md, sections 5.6 and 5.7).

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
 * most votes comes first. After "Not yet", it takes as many votes again.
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
	return db
		.select({ id: post.id, title: post.title })
		.from(post)
		.innerJoin(vote, eq(vote.postId, post.id))
		.leftJoin(putOff, eq(putOff.postId, post.id))
		.leftJoin(issue, eq(issue.postId, post.id))
		.where(
			and(
				isShown,
				inArray(post.status, ['new', 'review']),
				not(sql`coalesce(${isOrWillBeOpen}, false)`),
				gt(vote.createdAt, sql`coalesce(${putOff.at}, '-infinity')`)
			)
		)
		.groupBy(post.id)
		.having(sql`count(*) >= ${enough}`)
		.orderBy(desc(count()), asc(post.id));
}
