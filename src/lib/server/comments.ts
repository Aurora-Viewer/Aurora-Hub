import {
	and,
	desc,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	lte,
	ne,
	notInArray,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import {
	LONGEST_COMMENT,
	readTyped,
	type Board,
	type CommentRow,
	type PostComments
} from '../board.ts';
import { readWritten } from '../writing/written.ts';
import { hasPost, isSaid } from './board.ts';
import type { Database } from './db/index.ts';
import { comment, person, picture } from './db/schema.ts';
import { justHidComments } from './hiding.ts';
import {
	changePictures,
	readPictureRows,
	savePictures,
	type ReadyPicture,
	type SentPictures
} from './pictures.ts';
import { outdateReports, readMyReports } from './reports.ts';
import { signedBy } from './signed.ts';

/** How long its author can put a removed comment back. Then it is erased. */
export const REMOVED_LASTS = 60 * 60 * 1000;

/** A text of invisible characters only is empty too. */
export function isEmpty(text: string): boolean {
	return !/[^\s\p{Default_Ignorable_Code_Point}]/u.test(text);
}

/** A comment someone typed, or why it cannot be kept. A picture alone says enough. */
export function readComment(
	typed: string,
	pictures = 0
): { body: string } | { why: 'empty' | 'long' } {
	const body = readTyped(typed);
	if (isEmpty(body)) return pictures > 0 ? { body: '' } : { why: 'empty' };
	if (body.length > LONGEST_COMMENT) return { why: 'long' };
	return { body };
}

/**
 * What everyone sees. Its author also has what they can still put back, and what the team hid, which
 * the moderators have too.
 */
function seenBy(viewer: string | undefined, moderates: boolean, now: Date): SQL | undefined {
	const kept = or(
		isNull(comment.removedAt),
		gt(comment.removedAt, new Date(now.getTime() - REMOVED_LASTS))
	);
	return or(
		isSaid,
		viewer ? and(eq(comment.authorId, viewer), kept) : undefined,
		moderates ? isNull(comment.removedAt) : undefined
	);
}

/** The most answers of the questions on one page. */
const MOST_ANSWERS = 200;

/**
 * The newest comments of a post, in the order they were written. Answers go with their question, and
 * the question that waits for one comes first.
 */
export async function readComments(
	db: Database,
	postId: number,
	rows: number,
	viewer?: string,
	moderates = false,
	now = new Date()
): Promise<PostComments> {
	const read = (where: SQL | undefined, most: number) =>
		db
			.select({
				id: comment.id,
				authorId: comment.authorId,
				via: comment.via,
				author: person.username,
				photo: person.photoId,
				role: person.role,
				source: comment.source,
				byTeam: comment.byTeam,
				body: comment.body,
				question: comment.question,
				answerTo: comment.answerTo,
				helpedAt: comment.helpedAt,
				createdAt: comment.createdAt,
				editedAt: comment.editedAt,
				removedAt: comment.removedAt,
				hiddenAt: comment.hiddenAt
			})
			.from(comment)
			.leftJoin(person, eq(person.id, comment.authorId))
			.where(and(eq(comment.postId, postId), seenBy(viewer, moderates, now), where))
			.orderBy(desc(comment.createdAt), desc(comment.id))
			.limit(most);

	const { asked, open } = await readQuestions(db, postId);
	// An answer whose question was removed is a comment like the others.
	const alone = or(isNull(comment.answerTo), notInArray(comment.answerTo, asked));
	const found = await read(and(alone, open ? ne(comment.id, open) : undefined), rows + 1);
	const older = found.length > rows;
	const shown = found.slice(0, rows);
	const [pinned] = open ? await read(eq(comment.id, open), 1) : [];
	if (pinned) shown.push(pinned);
	const questions = shown.filter((one) => one.question && !one.removedAt).map((one) => one.id);
	const answers = questions.length
		? await read(inArray(comment.answerTo, questions), MOST_ANSWERS)
		: [];

	const ids = [...shown, ...answers].map((one) => one.id);
	const hidden = [...shown, ...answers].filter((one) => moderates && one.hiddenAt);
	const [pictures, reported, justHid] = await Promise.all([
		ids.length ? readPictureRows(db, inArray(picture.commentId, ids)) : [],
		readMyReports(db, viewer, postId, ids),
		justHidComments(
			db,
			viewer,
			hidden.map((one) => one.id),
			now
		)
	]);
	const row = (one: (typeof found)[number]): CommentRow => ({
		id: one.id,
		...signedBy(one),
		via: one.via,
		photo: one.photo,
		written: one.removedAt ? [] : readWritten(one.body),
		typed: viewer !== undefined && one.authorId === viewer && !one.removedAt ? one.body : '',
		pictures: one.removedAt ? [] : pictures.filter((each) => each.commentId === one.id),
		createdAt: one.createdAt,
		edited: one.editedAt !== null,
		mine: viewer !== undefined && one.authorId === viewer,
		removed: one.removedAt !== null,
		hidden: one.hiddenAt !== null,
		justHid: justHid.includes(one.id),
		helped: one.helpedAt !== null && one.removedAt === null && one.hiddenAt === null,
		reported: reported.get(one.id) ?? null,
		...(questions.includes(one.id) && {
			answers: answers
				.filter((each) => each.answerTo === one.id)
				.reverse()
				.map(row)
		})
	});
	return {
		pinned: pinned && row(pinned),
		rows: found.slice(0, rows).reverse().map(row),
		older
	};
}

/** One comment alone, for the moderators. */
export type OneComment = Pick<
	CommentRow,
	'id' | 'author' | 'origin' | 'fromTeam' | 'written' | 'pictures' | 'createdAt' | 'edited'
>;

export async function readOneComment(db: Database, id: number): Promise<OneComment | undefined> {
	const [[found], pictures] = await Promise.all([
		db
			.select({
				author: person.username,
				role: person.role,
				source: comment.source,
				byTeam: comment.byTeam,
				body: comment.body,
				createdAt: comment.createdAt,
				editedAt: comment.editedAt
			})
			.from(comment)
			.leftJoin(person, eq(person.id, comment.authorId))
			.where(eq(comment.id, id)),
		readPictureRows(db, eq(picture.commentId, id))
	]);
	if (!found) return undefined;
	const { body, createdAt, editedAt } = found;
	const edited = editedAt !== null;
	return { id, ...signedBy(found), createdAt, edited, written: readWritten(body), pictures };
}

/** The questions of the team on a post, and the one that waits for an answer: the newest only. */
async function readQuestions(db: Database, postId: number) {
	const here = and(eq(comment.postId, postId), isSaid);
	const [asked, helped] = await Promise.all([
		db
			.select({ id: comment.id })
			.from(comment)
			.where(and(here, comment.question))
			.orderBy(desc(comment.id)),
		db
			.select({ to: comment.answerTo })
			.from(comment)
			.where(and(here, isNotNull(comment.answerTo), isNotNull(comment.helpedAt)))
	]);
	const newest = asked[0]?.id;
	return {
		asked: asked.map((one) => one.id),
		open: helped.some((one) => one.to === newest) ? undefined : newest
	};
}

/** What a comment is, when it is more than one. */
export interface Asking {
	/** The team asks everyone: it is pinned until an answer helps. */
	question?: boolean;
	/** The question it answers. */
	answerTo?: number | undefined;
	/** The agent that wrote it for its author. */
	via?: string | undefined;
}

/** False when there is no such post. */
export async function addComment(
	db: Database,
	board: Board,
	postId: number,
	authorId: string,
	body: string,
	pictures: ReadyPicture[] = [],
	{ question = false, answerTo, via }: Asking = {}
): Promise<boolean> {
	if (!(await hasPost(db, board, postId))) return false;
	await db.transaction(async (step) => {
		// What someone wrote is never lost: without its question, it is a comment.
		const { asked } = answerTo ? await readQuestions(step, postId) : { asked: [] };
		const [added] = await step
			.insert(comment)
			.values({
				postId,
				authorId,
				via,
				body,
				question,
				answerTo: asked.find((id) => id === answerTo) ?? null
			})
			.returning({ id: comment.id });
		if (added) await savePictures(step, { commentId: added.id }, pictures);
	});
	return true;
}

/**
 * "This helps", or not after all. The question has its answer, so it is not pinned any more. False
 * when it is not an answer of someone else.
 */
export async function setHelped(
	db: Database,
	postId: number,
	id: number,
	personId: string,
	wanted: boolean,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(comment)
		.set({ helpedAt: wanted ? now : null })
		.where(
			and(
				eq(comment.id, id),
				eq(comment.postId, postId),
				isNotNull(comment.answerTo),
				isSaid,
				or(isNull(comment.authorId), ne(comment.authorId, personId))
			)
		)
		.returning({ id: comment.id });
	return done.length > 0;
}

/** Nobody sees them any more, not even their author. */
export async function eraseRemovedComments(db: Database, now: Date): Promise<void> {
	await eraseComments(db, lte(comment.removedAt, new Date(now.getTime() - REMOVED_LASTS)), now);
}

/**
 * Erases some comments. One that came with the import leaves an empty row with its number there:
 * without it, the next import would bring the comment back.
 */
export async function eraseComments(
	db: Database,
	which: SQL | undefined,
	now: Date
): Promise<void> {
	await db.delete(comment).where(and(which, isNull(comment.sourceNumber)));
	const ids = db.select({ id: comment.id }).from(comment).where(which);
	await db.delete(picture).where(inArray(picture.commentId, ids));
	await db
		.update(comment)
		.set({
			body: '',
			authorId: null,
			sourceAccount: null,
			via: null,
			answerTo: null,
			hiddenAt: null,
			helpedAt: null,
			removedAt: sql`coalesce(${comment.removedAt}, ${now.toISOString()})`
		})
		.where(and(which, or(ne(comment.body, ''), isNotNull(comment.authorId))));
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
	pictures?: SentPictures,
	now = new Date()
): Promise<boolean> {
	const mine = and(own(postId, id, authorId), isNull(comment.removedAt));
	return db.transaction(async (step) => {
		// A moderator may be answering about it at this very moment: moderation.ts takes the same lock.
		const [found] = await step
			.select({ body: comment.body })
			.from(comment)
			.where(mine)
			.for('update');
		if (!found) return false;
		const changed = pictures ? await changePictures(step, { commentId: id }, pictures) : false;
		if (changed || found.body !== body) {
			await step.update(comment).set({ body, editedAt: now }).where(mine);
			await outdateReports(step, { postId, commentId: id });
		}
		return true;
	});
}

/** Hides a comment from everyone. False when it is not theirs, or not there any more. */
export async function removeComment(
	db: Database,
	postId: number,
	id: number,
	authorId: string,
	now = new Date()
): Promise<boolean> {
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
