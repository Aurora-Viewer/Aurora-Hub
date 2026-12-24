import {
	and,
	asc,
	eq,
	exists,
	inArray,
	isNotNull,
	isNull,
	not,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import type { TakenBack } from '../../importing.ts';
import type { Database } from '../db/index.ts';
import {
	comment,
	crashDecision,
	decision,
	epicItem,
	feedPost,
	follow,
	issue,
	post,
	postStep,
	report,
	task,
	test,
	vote,
	work
} from '../db/schema.ts';
import { keepCount, whileClosed } from './parts.ts';

// Taking an import back, to start again: its posts go with everything on them, except those on which
// someone of the hub did something since. Nothing changes on GitHub.

/** How many go in one request: they take their pictures along. */
const POSTS_AT_ONCE = 100;

const isBrought = isNotNull(post.source);

/** Someone of the hub voted, wrote, decided or worked on it. What GitHub did by itself does not count. */
function isTouched(db: Database): SQL | undefined {
	const has = (table: PgTable, where: SQL | undefined) =>
		exists(
			db
				.select({ one: sql`1` })
				.from(table)
				.where(where)
		);
	return or(
		// Its author got it back, or it was changed.
		isNotNull(post.authorId),
		isNotNull(post.editedAt),
		has(vote, eq(vote.postId, post.id)),
		has(follow, eq(follow.postId, post.id)),
		has(
			comment,
			and(
				eq(comment.postId, post.id),
				or(
					// Written here, by someone or by a merge.
					isNull(comment.sourceNumber),
					// Its author got it back.
					isNotNull(comment.authorId),
					isNotNull(comment.editedAt),
					isNotNull(comment.removedAt),
					has(report, eq(report.commentId, comment.id))
				)
			)
		),
		has(report, eq(report.postId, post.id)),
		// Hidden, merged, or kept apart from another one.
		has(decision, or(eq(decision.postId, post.id), eq(decision.otherId, post.id))),
		has(postStep, and(eq(postStep.postId, post.id), isNotNull(postStep.personId))),
		has(issue, and(eq(issue.postId, post.id), eq(issue.made, true))),
		has(work, and(eq(work.postId, post.id), not(work.byGitHub))),
		has(epicItem, eq(epicItem.postId, post.id)),
		has(task, eq(task.postId, post.id)),
		has(test, eq(test.postId, post.id)),
		has(feedPost, eq(feedPost.postId, post.id)),
		has(crashDecision, eq(crashDecision.postId, post.id))
	);
}

/** What taking it back would remove, and what would stay. */
export async function countBrought(db: Database): Promise<Omit<TakenBack, 'gone'>> {
	const [all, stay] = await Promise.all([
		db.$count(post, isBrought),
		db.$count(post, and(isBrought, isTouched(db)))
	]);
	return { left: all - stay, stay };
}

/** Removes some of them, the oldest first: again until none is left. Nothing on an open hub. */
export async function takeBack(
	db: Database,
	by: { id: string },
	now = new Date(),
	most = POSTS_AT_ONCE
): Promise<TakenBack | undefined> {
	return whileClosed(db, async (step) => {
		const found = await step
			.select({ id: post.id })
			.from(post)
			.where(and(isBrought, not(isTouched(step) ?? sql`true`)))
			.orderBy(asc(post.id))
			.limit(most)
			.for('update');
		const ids = found.map(({ id }) => id);
		// The tables say what goes with them.
		if (ids.length > 0) await step.delete(post).where(inArray(post.id, ids));
		await keepCount(step, by, 'taken-back', { count: ids.length }, now);
		return { gone: ids.length, ...(await countBrought(step)) };
	});
}
