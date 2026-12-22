import { and, count, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { kindOf, otherBoard, type Board, type BoardSearch, type PostRow } from '../board.ts';
import type { Database } from './db/index.ts';
import { comment, follow, person, post, vote } from './db/schema.ts';

export interface BoardPage {
	posts: PostRow[];
	/** How many posts match, shown or not. */
	total: number;
	/** The same search without the "Fixed" filter, when that filter hides every match. */
	notFixedYet: number;
	/** Matches of the same search in the other list. */
	inOtherBoard: number;
}

/** The words a search looks for: every one has to be in the title or in the text. */
export function searchWords(text: string): string[] {
	return text
		.split(/\s+/)
		.filter((word) => word.length > 1 || /[^\x20-\x7e]/.test(word))
		.slice(0, 8);
}

/** `%` and `_` mean "anything" to the database: a person who types them means the characters. */
function contains(word: string): string {
	return `%${word.replace(/[\\%_]/g, '\\$&')}%`;
}

function matching(board: Board, words: string[]): SQL | undefined {
	return and(
		eq(post.kind, kindOf(board)),
		// A post that is not planned leaves the list; a search still finds it, with its reason.
		words.length === 0 ? ne(post.status, 'declined') : undefined,
		...words.map((word) => or(ilike(post.title, contains(word)), ilike(post.body, contains(word))))
	);
}

async function countPosts(db: Database, where: SQL | undefined): Promise<number> {
	const [row] = await db.select({ total: count() }).from(post).where(where);
	return row?.total ?? 0;
}

/** Did this person vote for the post of the row? A visitor did not. */
function votedBy(viewer: string | undefined): SQL<boolean> {
	if (!viewer) return sql<boolean>`false`;
	const mine = and(eq(vote.postId, post.id), eq(vote.personId, viewer));
	return sql<boolean>`exists (select 1 from ${vote} where ${mine})`;
}

/** One list, as its page shows it. */
export async function readBoard(
	db: Database,
	board: Board,
	search: BoardSearch,
	viewer?: string
): Promise<BoardPage> {
	const words = searchWords(search.text);
	const everyMatch = matching(board, words);
	const where =
		search.sort === 'fixed'
			? and(everyMatch, inArray(post.status, ['fixed', 'released']))
			: everyMatch;

	const votes = db
		.select({ postId: vote.postId, total: count().as('votes') })
		.from(vote)
		.groupBy(vote.postId)
		.as('votes');
	const comments = db
		.select({ postId: comment.postId, total: count().as('comments') })
		.from(comment)
		.where(isNull(comment.removedAt))
		.groupBy(comment.postId)
		.as('comments');
	const voteTotal = sql<number>`coalesce(${votes.total}, 0)`.mapWith(Number);
	const commentTotal = sql<number>`coalesce(${comments.total}, 0)`.mapWith(Number);

	const [posts, total] = await Promise.all([
		db
			.select({
				id: post.id,
				kind: post.kind,
				title: post.title,
				excerpt: sql<string>`left(${post.body}, 240)`,
				status: post.status,
				releasedIn: post.releasedIn,
				votes: voteTotal,
				voted: votedBy(viewer),
				comments: commentTotal
			})
			.from(post)
			.leftJoin(votes, eq(votes.postId, post.id))
			.leftJoin(comments, eq(comments.postId, post.id))
			.where(where)
			.orderBy(...(search.sort === 'new' ? [] : [desc(voteTotal)]), desc(post.id))
			.limit(search.rows),
		countPosts(db, where)
	]);

	// Only an empty list needs a way out.
	const empty = total === 0;
	const [notFixedYet, inOtherBoard] = await Promise.all([
		empty && search.sort === 'fixed' ? countPosts(db, everyMatch) : 0,
		empty && words.length > 0 ? countPosts(db, matching(otherBoard(board), words)) : 0
	]);
	return { posts, total, notFixedYet, inOtherBoard };
}

/** Will this person be told about the post of the row? A star they pressed, or not, wins. */
function followedBy(viewer: string | undefined): SQL<boolean> {
	if (!viewer) return sql<boolean>`false`;
	const mine = and(eq(follow.postId, post.id), eq(follow.personId, viewer));
	const chosen = sql`(select ${follow.wanted} from ${follow} where ${mine})`;
	return sql<boolean>`coalesce(${chosen}, ${post.authorId} = ${viewer} or ${votedBy(viewer)}, false)`;
}

export interface PostPage extends Omit<PostRow, 'excerpt'> {
	body: string;
	/** Their name in Second Life, or nothing once their account is deleted. */
	author: string | null;
	createdAt: Date;
	followed: boolean;
}

/** One post, or nothing when that number is not in this list. */
export async function readPost(
	db: Database,
	board: Board,
	id: number,
	viewer?: string
): Promise<PostPage | undefined> {
	const [found] = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			body: post.body,
			status: post.status,
			releasedIn: post.releasedIn,
			author: person.username,
			createdAt: post.createdAt,
			voted: votedBy(viewer),
			followed: followedBy(viewer)
		})
		.from(post)
		.leftJoin(person, eq(person.id, post.authorId))
		.where(inBoard(board, id));
	if (!found) return undefined;
	const [votes, comments] = await Promise.all([
		db.$count(vote, eq(vote.postId, id)),
		db.$count(comment, and(eq(comment.postId, id), isNull(comment.removedAt)))
	]);
	return { ...found, votes, comments };
}

function inBoard(board: Board, id: number): SQL | undefined {
	return and(eq(post.id, id), eq(post.kind, kindOf(board)));
}

export async function hasPost(db: Database, board: Board, id: number): Promise<boolean> {
	return (await db.$count(post, inBoard(board, id))) > 0;
}

/**
 * Says "Me too" or "I want this", or takes it back. Who says it is told about the post, even when
 * they had put its star out. False when there is no such post.
 */
export async function setVote(
	db: Database,
	board: Board,
	id: number,
	personId: string,
	wanted: boolean
): Promise<boolean> {
	if (!(await hasPost(db, board, id))) return false;
	if (!wanted) {
		await db.delete(vote).where(and(eq(vote.postId, id), eq(vote.personId, personId)));
		return true;
	}
	await db.transaction(async (step) => {
		await step.insert(vote).values({ postId: id, personId }).onConflictDoNothing();
		await step
			.delete(follow)
			.where(and(eq(follow.postId, id), eq(follow.personId, personId), eq(follow.wanted, false)));
	});
	return true;
}

/** The star: be told about a post, or not any more. False when there is no such post. */
export async function setFollow(
	db: Database,
	board: Board,
	id: number,
	personId: string,
	wanted: boolean
): Promise<boolean> {
	return db.transaction(async (step) => {
		if (!(await hasPost(step, board, id))) return false;
		await step.delete(follow).where(and(eq(follow.postId, id), eq(follow.personId, personId)));
		// What is kept is a choice: a post they wrote or voted for is followed without one.
		const now = await readPost(step, board, id, personId);
		if (now?.followed !== wanted) {
			await step
				.insert(follow)
				.values({ postId: id, personId, wanted })
				// The star pressed twice at once.
				.onConflictDoUpdate({ target: [follow.postId, follow.personId], set: { wanted } });
		}
		return true;
	});
}
