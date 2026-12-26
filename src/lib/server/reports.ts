import { and, asc, eq, inArray, not, or, sql } from 'drizzle-orm';
import type { Board } from '../board.ts';
import { mayHide, mayReport } from '../moderation.ts';
import type { Report, Reported, ReportLine } from '../reports.ts';
import { inBoard, isSaid, isShown } from './board.ts';
import type { Database } from './db/index.ts';
import { comment, decision, person, post, report } from './db/schema.ts';
import type { Person } from './sign-in/sessions.ts';
import { isFromTeam } from './signed.ts';

// What people tell the moderators about a post or a comment (docs/SPEC.md, section 7.1). Its author
// never knows who it was. A decision answers all that was said until then, and Undo asks again.

/** What is reported: a post, or one of its comments. */
export interface ReportedThing {
	postId: number;
	commentId?: number | undefined;
}

/** What a moderator answers about, and which text of it they saw. */
export interface SeenThing extends ReportedThing {
	version?: string | undefined;
}

type Reader = Pick<Person, 'id' | 'rights' | 'role'>;

const isAbout = ({ postId, commentId }: ReportedThing) =>
	commentId ? eq(report.commentId, commentId) : eq(report.postId, postId);

/** A decision answered it, and nobody took that back. */
const isAnswered = sql<boolean>`exists (
	select 1 from ${decision}
	where ${decision.id} = ${report.decisionId} and ${decision.undoneAt} is null
)`;

/** Who wrote it, when everyone sees it. The questions of the team are nobody's. */
async function readAuthor(db: Database, board: Board, { postId, commentId }: ReportedThing) {
	const [found] = commentId
		? await db
				.select({ authorId: comment.authorId, role: person.role, byTeam: comment.byTeam })
				.from(comment)
				.innerJoin(post, eq(post.id, comment.postId))
				.leftJoin(person, eq(person.id, comment.authorId))
				.where(
					and(eq(comment.id, commentId), inBoard(board, postId), isSaid, not(comment.question))
				)
		: await db
				.select({ authorId: post.authorId, role: person.role, byTeam: post.byTeam })
				.from(post)
				.leftJoin(person, eq(person.id, post.authorId))
				.where(inBoard(board, postId));
	return found;
}

/**
 * Tells the moderators. Once for each person: what they said first stays, unless the text changed since
 * a moderator answered it.
 */
export async function addReport(
	db: Database,
	by: Reader,
	board: Board,
	about: ReportedThing,
	{ fault, words }: Report,
	now = new Date()
): Promise<'done' | 'gone' | 'not-theirs'> {
	const found = await readAuthor(db, board, about);
	if (!found) return 'gone';
	const mine = found.authorId === by.id;
	if (!mayReport(by, { mine, fromTeam: isFromTeam(found) })) return 'not-theirs';
	const { postId, commentId } = about;
	await db
		.insert(report)
		.values({
			...(commentId ? { commentId } : { postId }),
			personId: by.id,
			fault,
			words,
			createdAt: now
		})
		.onConflictDoUpdate({
			target: [commentId ? report.commentId : report.postId, report.personId],
			set: { fault, words: words ?? null, createdAt: now, decisionId: null, outdated: false },
			setWhere: and(report.outdated, isAnswered)
		});
	return 'done';
}

/** What waits for this person: only what they may hide. What was reported first comes first. */
export async function readWaitingReports(
	db: Database,
	who: Reader
): Promise<{ id: number; title: string; commentId: number | null }[]> {
	const authorId = sql<string | null>`case
		when ${report.commentId} is null then ${post.authorId} else ${comment.authorId}
	end`;
	const byTeam = sql<boolean>`coalesce(${comment.byTeam}, ${post.byTeam})`;
	const found = await db
		.select({
			id: post.id,
			title: post.title,
			commentId: report.commentId,
			authorId,
			role: person.role,
			byTeam
		})
		.from(report)
		.leftJoin(comment, eq(comment.id, report.commentId))
		.innerJoin(post, eq(post.id, sql`coalesce(${report.postId}, ${comment.postId})`))
		.leftJoin(person, eq(person.id, authorId))
		.where(and(not(isAnswered), isShown, isSaid))
		.orderBy(asc(report.createdAt), asc(report.id));
	return found
		.filter((one) => mayHide(who, { mine: one.authorId === who.id, fromTeam: isFromTeam(one) }))
		.map(({ id, title, commentId }) => ({ id, title, commentId }));
}

/** What was said about it and still waits, the oldest first. */
export function readReports(db: Database, about: ReportedThing): Promise<ReportLine[]> {
	return db
		.select({
			id: report.id,
			fault: report.fault,
			words: report.words,
			by: person.username,
			createdAt: report.createdAt
		})
		.from(report)
		.innerJoin(person, eq(person.id, report.personId))
		.where(and(isAbout(about), not(isAnswered)))
		.orderBy(asc(report.createdAt), asc(report.id));
}

/** What became of what this person reported on one page: the post, and these comments of it. */
export async function readMyReports(
	db: Database,
	me: string | undefined,
	postId: number,
	commentIds: number[]
): Promise<Map<number | 'post', Reported>> {
	if (!me) return new Map();
	const here = or(eq(report.postId, postId), inArray(report.commentId, commentIds));
	const found = await db
		.select({ commentId: report.commentId, answered: isAnswered })
		.from(report)
		.where(and(eq(report.personId, me), here, not(and(report.outdated, isAnswered) ?? isAnswered)));
	return new Map(found.map((one) => [one.commentId ?? 'post', one.answered ? 'kept' : 'waits']));
}

/** This decision answers what was said about it. */
export async function answerReports(
	step: Database,
	about: ReportedThing,
	decisionId: number
): Promise<void> {
	await step
		.update(report)
		.set({ decisionId, outdated: false })
		.where(and(isAbout(about), not(isAnswered)));
}

/** Its text changed: what a moderator said of it was about the one of before. Nobody is asked again. */
export async function outdateReports(step: Database, about: ReportedThing): Promise<void> {
	await step
		.update(report)
		.set({ outdated: true })
		.where(and(isAbout(about), isAnswered));
}

/** The text of a merged post is a comment of the other one: what was said about it goes along. */
export async function moveReports(step: Database, id: number, commentId: number): Promise<void> {
	await step.update(report).set({ postId: null, commentId }).where(eq(report.postId, id));
}

/** The post is one of its own again. */
export async function moveReportsBack(
	step: Database,
	id: number,
	commentId: number
): Promise<void> {
	await step
		.update(report)
		.set({ postId: id, commentId: null })
		.where(eq(report.commentId, commentId));
}
