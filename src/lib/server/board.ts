import {
	and,
	asc,
	count,
	desc,
	eq,
	gt,
	ilike,
	inArray,
	isNull,
	ne,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import {
	kindOf,
	otherBoard,
	type Board,
	type BoardSearch,
	type Hidden,
	type PictureRow,
	type PostRow,
	type Signed,
	type Source,
	type Sort
} from '../board.ts';
import { readPostNumber } from '../address.ts';
import { plainText, readWritten, type Block } from '../writing/written.ts';
import type { Database } from './db/index.ts';
import { comment, follow, person, picture, post, postStep, vote } from './db/schema.ts';
import { readPictureRows } from './pictures.ts';
import { signedBy } from './signed.ts';
import { wordsOf } from './words.ts';

export interface BoardPage {
	posts: PostRow[];
	/** The search asks for something. A sign alone, or one letter, shows the whole list. */
	asked: boolean;
	/** How many posts match, shown or not. */
	total: number;
	/** The same search without the "Fixed" filter, when that filter hides every match. */
	notFixedYet: number;
	/** Matches of the same search in the other list. */
	inOtherBoard: number;
}

/** Everyone sees it. What waits, was refused or was merged is in no list: moderation.ts. */
export const isShown = isNull(post.hidden);
/** Everyone sees it: its author did not remove it, and no moderator hid it. */
export const isSaid = and(isNull(comment.removedAt), isNull(comment.hiddenAt));

/** The words a search looks for, as they were typed. */
export function searchWords(text: string): string[] {
	return text
		.split(/\s+/)
		.filter((word) => word.length > 1 || /[^\x20-\x7e]/.test(word))
		.slice(0, 8);
}

/** `%` and `_` mean "anything" to the database: a person who types them means the characters. */
export function contains(word: string): string {
	return `%${word.replace(/[\\%_]/g, '\\$&')}%`;
}

/** The post has this word in its title or its text, in any form: words.ts. */
export function hasWord(word: SQL | string): SQL {
	const one = sql`array[${word}]::text[]`;
	return sql`(${post.titleWords} @> ${one} or ${post.bodyWords} @> ${one})`;
}

/** The piece that was typed is there, "telep" too, or another form of the word: "teleports". */
function says(word: string): SQL | undefined {
	const typed = or(ilike(post.title, contains(word)), ilike(post.body, contains(word)));
	const forms = /\p{L}/u.test(word) ? [...wordsOf(word).keys()] : [];
	return forms.length > 0 ? or(typed, and(...forms.map(hasWord))) : typed;
}

/** The post with this number, and those a merge took it to. The one of them in the lists has it now. */
export const isOnTheWayOf = (id: number): SQL => sql`${post.id} in (
	with recursive way as (
		select id, merged_into from ${post} where id = ${id}
		union
		select next.id, next.merged_into from ${post} as next
			join way on way.merged_into = next.id
	) select id from way
)`;

/**
 * What a search asks of a post: every word, or its number on the hub, never the one of GitHub.
 * Nothing when it has neither.
 */
export function askedOf(text: string): SQL | undefined {
	const number = readPostNumber(text);
	return or(
		number === undefined ? undefined : isOnTheWayOf(number),
		and(...searchWords(text).map(says))
	);
}

function matching(board: Board, asked: SQL | undefined): SQL | undefined {
	return and(
		eq(post.kind, kindOf(board)),
		isShown,
		// A post that is not planned leaves the list; a search still finds it, with its reason.
		asked ?? ne(post.status, 'declined')
	);
}

async function countPosts(db: Database, where: SQL | undefined): Promise<number> {
	const [row] = await db.select({ total: count() }).from(post).where(where);
	return row?.total ?? 0;
}

/** How many people want the post of the row: here, and on the board it came from. */
export function votesOf(): SQL<number> {
	const here = sql`select count(*) from ${vote} where ${eq(vote.postId, post.id)}`;
	return sql<number>`(${post.oldVotes} + (${here}))`.mapWith(Number);
}

/** Did this person vote for the post of the row? A visitor did not. */
function votedBy(viewer: string | undefined): SQL<boolean> {
	if (!viewer) return sql<boolean>`false`;
	const mine = and(eq(vote.postId, post.id), eq(vote.personId, viewer));
	return sql<boolean>`exists (select 1 from ${vote} where ${mine})`;
}

/** Why the post of the row is not planned: what the team said last. */
function whyNot(): SQL<string | null> {
	const said = and(eq(postStep.postId, post.id), eq(postStep.status, 'declined'));
	return sql<string | null>`case when ${eq(post.status, 'declined')} then (
		select ${postStep.text} from ${postStep} where ${said} order by ${postStep.id} desc limit 1
	) end`;
}

/** When the team last changed the post of the row, or when it was written. */
function changedAt(): SQL<Date> {
	const last = sql`select max(${postStep.createdAt}) from ${postStep} where ${eq(postStep.postId, post.id)}`;
	return sql`greatest(${post.createdAt}, (${last}))`.mapWith(post.createdAt);
}

/** The longest beginning of a text a list shows. */
const EXCERPT = 240;

/** The lines of a list, for these posts. */
export async function readRows(
	db: Database,
	viewer: string | undefined,
	where: SQL | undefined,
	{
		sort,
		rows,
		text = '',
		after
	}: {
		sort: Sort | 'changed';
		rows: number;
		text?: string;
		/** For who goes through all of them: those with a higher number, the lowest first. */
		after?: number | undefined;
	} = {
		sort: 'popular',
		rows: 100
	}
): Promise<PostRow[]> {
	const comments = db
		.select({ postId: comment.postId, total: count().as('comments') })
		.from(comment)
		.where(isSaid)
		.groupBy(comment.postId)
		.as('comments');
	const commentTotal = sql<number>`coalesce(${comments.total}, 0)`.mapWith(Number);
	const mostVotes = [desc(votesOf())];
	const first = { popular: mostVotes, fixed: mostVotes, new: [], changed: [desc(changedAt())] }[
		sort
	];
	// Whoever typed the number of a post wants that one.
	const number = readPostNumber(text);
	const numbered = number === undefined ? [] : [desc(isOnTheWayOf(number))];
	const found = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			// Enough to fill it once the signs of the formatting are gone.
			excerpt: sql<string>`left(${post.body}, ${sql.raw(String(3 * EXCERPT))})`,
			status: post.status,
			releasedIn: post.releasedIn,
			whyNot: whyNot(),
			votes: votesOf(),
			voted: votedBy(viewer),
			comments: commentTotal,
			hidden: post.hidden,
			changedAt: changedAt()
		})
		.from(post)
		.leftJoin(comments, eq(comments.postId, post.id))
		.where(after === undefined ? where : and(where, gt(post.id, after)))
		.orderBy(...(after === undefined ? [...numbered, ...first, desc(post.id)] : [asc(post.id)]))
		.limit(rows);
	return found.map((row) => ({ ...row, excerpt: excerptOf(row.excerpt) }));
}

/** The beginning of a text, without the signs of its formatting. */
export const excerptOf = (body: string): string =>
	plainText(body.slice(0, 3 * EXCERPT)).slice(0, EXCERPT);

/** One list, as its page shows it. */
export async function readBoard(
	db: Database,
	board: Board,
	search: BoardSearch,
	viewer?: string
): Promise<BoardPage> {
	const asked = askedOf(search.text);
	const everyMatch = matching(board, asked);
	const where =
		search.sort === 'fixed'
			? and(everyMatch, inArray(post.status, ['fixed', 'released']))
			: everyMatch;

	const [posts, total] = await Promise.all([
		readRows(db, viewer, where, search),
		countPosts(db, where)
	]);

	// Only an empty list needs a way out.
	const empty = total === 0;
	const [notFixedYet, inOtherBoard] = await Promise.all([
		empty && search.sort === 'fixed' ? countPosts(db, everyMatch) : 0,
		empty && asked ? countPosts(db, matching(otherBoard(board), asked)) : 0
	]);
	return { posts, asked: asked !== undefined, total, notFixedYet, inOtherBoard };
}

/** Will this person be told about the post of the row? A star they pressed, or not, wins. */
function followedBy(viewer: string | undefined): SQL<boolean> {
	if (!viewer) return sql<boolean>`false`;
	const mine = and(eq(follow.postId, post.id), eq(follow.personId, viewer));
	const chosen = sql`(select ${follow.wanted} from ${follow} where ${mine})`;
	return sql<boolean>`coalesce(${chosen}, ${post.authorId} = ${viewer} or ${votedBy(viewer)}, false)`;
}

/** The posts someone is told about: those of the star of their pages. */
export function isFollowed(me: string): SQL | undefined {
	return and(
		isShown,
		sql`${post.id} in (
			(
				select id from ${post} where author_id = ${me}
				union select post_id from ${vote} where person_id = ${me}
				union select post_id from ${follow} where person_id = ${me} and wanted
			)
			except select post_id from ${follow} where person_id = ${me} and not wanted
		)`
	);
}

export interface PostPage
	extends Omit<PostRow, 'excerpt' | 'whyNot' | 'hidden' | 'changedAt'>, Signed {
	written: Block[];
	/** How to see a problem too. */
	steps: Block[];
	/** Why an idea would help. */
	why: Block[];
	/** Where a problem was seen: the version of Aurora, the system, the graphics card. */
	viewer: string | null;
	pictures: PictureRow[];
	/** Its author is of the team, or the team wrote it on the board it came from. */
	fromTeam: boolean;
	createdAt: Date;
	/** Its author changed it since. */
	edited: boolean;
	followed: boolean;
	/** It waits for a moderator, or one hid it: only its author and the moderators get it. */
	hidden: Exclude<Hidden, 'merged'> | null;
	/** The board before the hub it was on, whoever signs it. */
	from: Source | null;
	/** Written by the person who reads this. */
	mine: boolean;
}

/** One post, or nothing when that number is not in this list, or not for this person. */
export async function readPost(
	db: Database,
	board: Board,
	id: number,
	viewer?: string,
	moderates = false
): Promise<PostPage | undefined> {
	const [found] = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			body: post.body,
			steps: post.steps,
			why: post.why,
			viewer: post.viewer,
			status: post.status,
			releasedIn: post.releasedIn,
			author: person.username,
			role: person.role,
			source: post.source,
			byTeam: post.byTeam,
			votes: votesOf(),
			createdAt: post.createdAt,
			edited: sql<boolean>`${post.editedAt} is not null`,
			hidden: post.hidden,
			mine: viewer ? sql<boolean>`${eq(post.authorId, viewer)} is true` : sql<boolean>`false`,
			voted: votedBy(viewer),
			followed: followedBy(viewer)
		})
		.from(post)
		.leftJoin(person, eq(person.id, post.authorId))
		.where(and(eq(post.id, id), eq(post.kind, kindOf(board))));
	if (!found) return undefined;
	const { hidden, body, role, source, byTeam, ...rest } = found;
	if (hidden === 'merged' || (hidden && !found.mine && !moderates)) return undefined;
	const [comments, pictures] = await Promise.all([
		db.$count(comment, and(eq(comment.postId, id), isSaid)),
		readPictureRows(db, eq(picture.postId, id))
	]);
	return {
		...rest,
		...signedBy({ author: found.author, role, source, byTeam }),
		from: source,
		hidden,
		written: readWritten(body),
		steps: readWritten(found.steps ?? ''),
		why: readWritten(found.why ?? ''),
		comments,
		pictures
	};
}

/** The post with that number, when everyone sees it: nobody votes for, follows or moves another. */
export function inBoard(board: Board, id: number): SQL | undefined {
	return and(eq(post.id, id), eq(post.kind, kindOf(board)), isShown);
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
		// What is kept is a choice: a post they wrote or voted for is followed without one. Except for one
		// from before the hub: the bell reads there since when they are told.
		const [now] = await step
			.select({ followed: followedBy(personId), source: post.source })
			.from(post)
			.where(eq(post.id, id));
		if (now?.followed !== wanted || now.source) {
			await step
				.insert(follow)
				.values({ postId: id, personId, wanted })
				// The star pressed twice at once.
				.onConflictDoUpdate({ target: [follow.postId, follow.personId], set: { wanted } });
		}
		return true;
	});
}
