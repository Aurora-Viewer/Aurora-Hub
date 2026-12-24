import { and, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import { kindOf, type Board } from '../board.ts';
import { mayHide } from '../moderation.ts';
import { canUndo } from '../progress.ts';
import { keepChange } from './activity.ts';
import type { Database } from './db/index.ts';
import { comment, decision, person, photo, post } from './db/schema.ts';
import { answerReports } from './reports.ts';
import { isFromTeam, type Written } from './signed.ts';
import type { Person } from './sign-in/sessions.ts';

// What a moderator takes away from everyone, and gives back (docs/SPEC.md, section 7.1). A post or a
// comment stays in its table with everything that goes with it. Only a photo is erased.

/** Whoever decides. */
type By = Pick<Person, 'id' | 'rights' | 'role'>;

/** Done, not there any more, or not for this person to decide. */
export type Outcome = 'done' | 'gone' | 'not-theirs';

const isTheirs = (by: By, one: Written & { authorId: string | null }) =>
	mayHide(by, { mine: one.authorId === by.id, fromTeam: isFromTeam(one) });

/** What says whether everyone sees a post, and whether everyone sees a comment. */
export const aboutPost = inArray(decision.what, ['publish', 'reject', 'hide']);
export const aboutComment = inArray(decision.what, ['hide-comment', 'show-comment']);

type Decision = typeof decision.$inferSelect;

/** What was decided and still holds, the newest first. */
const readDecisions = (db: Database, about: SQL | undefined): Promise<Decision[]> =>
	db
		.select()
		.from(decision)
		.where(and(about, isNull(decision.undoneAt)))
		.orderBy(desc(decision.id));

/** Whoever hid something a moment ago can take it back, as if it never was. */
const isUndo = (last: Decision | undefined, by: string | undefined, now: Date) =>
	(last?.what === 'hide' || last?.what === 'hide-comment') &&
	last.personId === by &&
	canUndo(last.createdAt, now);

async function decide(
	step: Database,
	by: By,
	made: Pick<Decision, 'what' | 'postId'> & { commentId?: number },
	now: Date
): Promise<void> {
	const { what, postId, commentId } = made;
	const [last] = await readDecisions(
		step,
		commentId
			? and(eq(decision.commentId, commentId), aboutComment)
			: and(eq(decision.postId, postId), aboutPost)
	);
	if (last && (what === 'publish' || what === 'show-comment') && isUndo(last, by.id, now)) {
		await step.update(decision).set({ undoneAt: now }).where(eq(decision.id, last.id));
	} else {
		const [added] = await step
			.insert(decision)
			.values({ ...made, personId: by.id, createdAt: now })
			.returning({ id: decision.id });
		if (added && (what === 'hide' || what === 'hide-comment')) {
			await answerReports(step, { postId, commentId }, added.id);
		}
	}
}

/** "Hide this post", or everyone sees it again. */
export async function setPostHidden(
	db: Database,
	by: By,
	board: Board,
	id: number,
	wanted: boolean,
	now = new Date()
): Promise<Outcome> {
	return db.transaction(async (step) => {
		const [found] = await step
			.select({
				hidden: post.hidden,
				authorId: post.authorId,
				role: person.role,
				byTeam: post.byTeam
			})
			.from(post)
			.leftJoin(person, eq(person.id, post.authorId))
			.where(and(eq(post.id, id), eq(post.kind, kindOf(board))))
			.for('update', { of: post });
		// One that waits is for the queue, and a merged one is a part of another.
		if (!found || found.hidden === 'held' || found.hidden === 'merged') return 'gone';
		if (!isTheirs(by, found)) return 'not-theirs';
		// Someone else was quicker.
		if ((found.hidden !== null) === wanted) return 'done';
		await step
			.update(post)
			.set({ hidden: wanted ? 'rejected' : null })
			.where(eq(post.id, id));
		await decide(step, by, { what: wanted ? 'hide' : 'publish', postId: id }, now);
		return 'done';
	});
}

/** "Hide this comment", or everyone sees it again. The team removes its questions itself. */
export async function setCommentHidden(
	db: Database,
	by: By,
	postId: number,
	id: number,
	wanted: boolean,
	now = new Date()
): Promise<Outcome> {
	return db.transaction(async (step) => {
		const [found] = await step
			.select({
				hiddenAt: comment.hiddenAt,
				question: comment.question,
				authorId: comment.authorId,
				role: person.role,
				byTeam: comment.byTeam
			})
			.from(comment)
			.leftJoin(person, eq(person.id, comment.authorId))
			.where(and(eq(comment.id, id), eq(comment.postId, postId), isNull(comment.removedAt)))
			.for('update', { of: comment });
		if (!found) return 'gone';
		if (found.question || !isTheirs(by, found)) return 'not-theirs';
		if ((found.hiddenAt !== null) === wanted) return 'done';
		await step
			.update(comment)
			.set({ hiddenAt: wanted ? now : null })
			.where(eq(comment.id, id));
		const what = wanted ? 'hide-comment' : 'show-comment';
		await decide(step, by, { what, postId, commentId: id }, now);
		return 'done';
	});
}

/** Did this person hide that post a moment ago? Showing it again is their Undo. */
export async function justHidPost(
	db: Database,
	by: string | undefined,
	id: number,
	now = new Date()
): Promise<boolean> {
	const [last] = await readDecisions(db, and(eq(decision.postId, id), aboutPost));
	return isUndo(last, by, now);
}

/** The same, for those of these comments. */
export async function justHidComments(
	db: Database,
	by: string | undefined,
	ids: number[],
	now = new Date()
): Promise<number[]> {
	if (ids.length === 0) return [];
	const found = await readDecisions(db, and(inArray(decision.commentId, ids), aboutComment));
	return ids.filter((id) =>
		isUndo(
			found.find((one) => one.commentId === id),
			by,
			now
		)
	);
}

/**
 * Removes the photo beside a comment, and those they could still put back. For good: a moderator said
 * that nobody should see it.
 */
export async function removePhoto(
	db: Database,
	by: By,
	postId: number,
	commentId: number,
	photoId: string,
	now = new Date()
): Promise<Outcome> {
	return db.transaction(async (step) => {
		const [found] = await step
			.select({
				authorId: person.id,
				role: person.role,
				byTeam: comment.byTeam,
				photo: person.photoId
			})
			.from(comment)
			.innerJoin(person, eq(person.id, comment.authorId))
			.where(and(eq(comment.id, commentId), eq(comment.postId, postId)))
			.for('update', { of: person });
		if (!found) return 'gone';
		if (!isTheirs(by, found)) return 'not-theirs';
		// They sent another one meanwhile, and nobody looked at that one.
		if (found.photo !== photoId) return 'done';
		const { authorId } = found;
		await step.delete(photo).where(eq(photo.personId, authorId));
		const made = { what: 'photo', aboutId: authorId, before: 'yes', after: 'no' } as const;
		await keepChange(step, by, made, now);
		return 'done';
	});
}
