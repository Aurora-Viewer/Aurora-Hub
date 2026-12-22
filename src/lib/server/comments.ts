import { and, desc, eq, gt, isNotNull, isNull, lte, or, type SQL } from 'drizzle-orm';
import { LONGEST_COMMENT, readTyped, type Board, type CommentRow } from '../board.ts';
import { isTeam } from '../roles.ts';
import { hasPost } from './board.ts';
import type { Database } from './db/index.ts';
import { comment, person } from './db/schema.ts';

/** How long its author can put a removed comment back. Then it is erased. */
export const REMOVED_LASTS = 60 * 60 * 1000;

/** A comment someone typed, or why it cannot be kept. */
export function readComment(typed: string): { body: string } | { why: 'empty' | 'long' } {
	const body = readTyped(typed);
	// A comment of invisible characters only is empty too.
	if (!/[^\s\p{Default_Ignorable_Code_Point}]/u.test(body)) return { why: 'empty' };
	if (body.length > LONGEST_COMMENT) return { why: 'long' };
	return { body };
}

/** The newest comments of a post, in the order they were written. */
export async function readComments(
	db: Database,
	postId: number,
	rows: number,
	viewer?: string,
	now = new Date()
): Promise<CommentRow[]> {
	const theirsToPutBack = viewer
		? and(
				eq(comment.authorId, viewer),
				gt(comment.removedAt, new Date(now.getTime() - REMOVED_LASTS))
			)
		: undefined;
	const found = await db
		.select({
			id: comment.id,
			authorId: comment.authorId,
			author: person.username,
			role: person.role,
			body: comment.body,
			createdAt: comment.createdAt,
			editedAt: comment.editedAt,
			removedAt: comment.removedAt
		})
		.from(comment)
		.leftJoin(person, eq(person.id, comment.authorId))
		.where(and(eq(comment.postId, postId), or(isNull(comment.removedAt), theirsToPutBack)))
		.orderBy(desc(comment.createdAt), desc(comment.id))
		.limit(rows);
	return found.reverse().map((one) => ({
		id: one.id,
		author: one.author,
		fromTeam: isTeam(one.role ?? undefined),
		body: one.removedAt ? '' : one.body,
		createdAt: one.createdAt,
		edited: one.editedAt !== null,
		mine: viewer !== undefined && one.authorId === viewer,
		removed: one.removedAt !== null
	}));
}

/** False when there is no such post. */
export async function addComment(
	db: Database,
	board: Board,
	postId: number,
	authorId: string,
	body: string
): Promise<boolean> {
	if (!(await hasPost(db, board, postId))) return false;
	await db.insert(comment).values({ postId, authorId, body });
	await eraseRemoved(db);
	return true;
}

/** Nobody sees them any more, not even their author. */
async function eraseRemoved(db: Database, now = new Date()): Promise<void> {
	await db.delete(comment).where(lte(comment.removedAt, new Date(now.getTime() - REMOVED_LASTS)));
}

/** Someone changes their own comments only, whatever the page asks. */
function own(postId: number, id: number, authorId: string): SQL | undefined {
	return and(eq(comment.id, id), eq(comment.postId, postId), eq(comment.authorId, authorId));
}

/** False when it is not theirs, or not there any more. */
export async function editComment(
	db: Database,
	postId: number,
	id: number,
	authorId: string,
	body: string,
	now = new Date()
): Promise<boolean> {
	const mine = and(own(postId, id, authorId), isNull(comment.removedAt));
	const [found] = await db.select({ body: comment.body }).from(comment).where(mine);
	if (!found) return false;
	if (found.body !== body) await db.update(comment).set({ body, editedAt: now }).where(mine);
	return true;
}

/** Hides a comment from everyone. False when it is not theirs, or not there any more. */
export async function removeComment(
	db: Database,
	postId: number,
	id: number,
	authorId: string,
	now = new Date()
): Promise<boolean> {
	await eraseRemoved(db, now);
	const done = await db
		.update(comment)
		.set({ removedAt: now })
		.where(and(own(postId, id, authorId), isNull(comment.removedAt)))
		.returning({ id: comment.id });
	return done.length > 0;
}

/** Undo. False when it is too late, or when it is not theirs. */
export async function putCommentBack(
	db: Database,
	postId: number,
	id: number,
	authorId: string,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(comment)
		.set({ removedAt: null })
		.where(
			and(
				own(postId, id, authorId),
				isNotNull(comment.removedAt),
				gt(comment.removedAt, new Date(now.getTime() - REMOVED_LASTS))
			)
		)
		.returning({ id: comment.id });
	return done.length > 0;
}
