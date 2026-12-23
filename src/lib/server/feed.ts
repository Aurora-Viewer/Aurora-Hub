import {
	and,
	asc,
	count,
	desc,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	lte,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import { readPostNumber } from '../address.ts';
import type { FeedNews } from '../bell.ts';
import type { PictureSize } from '../board.ts';
import {
	FIRST_COMMENTS,
	type FeedComment,
	type FeedPlace,
	type FeedPost,
	type LinkedPost
} from '../feed.ts';
import { typed } from '../form.ts';
import { isTeam, leads, ROLES, type Role } from '../roles.ts';
import { plainText, readWritten } from '../writing/written.ts';
import { keepChange } from './activity.ts';
import { isShown } from './board.ts';
import { readComment, REMOVED_LASTS } from './comments.ts';
import type { Database } from './db/index.ts';
import {
	change,
	feedComment,
	feedLike,
	feedPost,
	feedRead,
	person,
	picture,
	post
} from './db/schema.ts';
import { whereIsNow } from './moderation.ts';
import { markNames, namedAs } from './names.ts';
import {
	changePictures,
	readPictureRows,
	readPictures,
	savePictures,
	type ReadyPicture,
	type SentPictures
} from './pictures.ts';

// The wall of the team (docs/SPEC.md, section 7.10). Everything about it is read and written here and
// nowhere else: its page, its pictures, its news and what someone takes away with their data. The
// page has checked that whoever asks is of the team; the news and the pictures check it here.

/** Whoever asks. */
export interface Teammate {
	id: string;
	username: string;
	role: Role;
}

/** The two things people write on the wall. */
const TABLES = { post: feedPost, comment: feedComment } as const;
export type Written = keyof typeof TABLES;

const TEAM = ROLES.filter((role) => isTeam(role));

/** Nobody gets them back any more. */
async function eraseRemoved(db: Database, now: Date): Promise<void> {
	const late = new Date(now.getTime() - REMOVED_LASTS);
	await db.delete(feedPost).where(lte(feedPost.removedAt, late));
	await db.delete(feedComment).where(lte(feedComment.removedAt, late));
}

/** Whoever removed something still gets its line, to put it back. */
const canPutBack = (table: (typeof TABLES)[Written], me: string, now: Date) =>
	and(eq(table.removedBy, me), gt(table.removedAt, new Date(now.getTime() - REMOVED_LASTS)));

const hasPost = async (db: Database, id: number) =>
	(await db.$count(feedPost, and(eq(feedPost.id, id), isNull(feedPost.removedAt)))) > 0;

/** The post of the hub that was typed, by its number or its address. One that was merged is where it is now. */
export async function findAbout(db: Database, text: string): Promise<number | undefined> {
	const id = readPostNumber(text);
	if (!id) return undefined;
	if ((await db.$count(post, and(eq(post.id, id), isShown))) > 0) return id;
	return (await whereIsNow(db, id))?.id;
}

/** What someone wrote for the wall, or the first thing that is wrong with it. */
export async function readFeedPost(db: Database, form: FormData, me: string) {
	const sent = { text: typed(form, 'body'), about: typed(form, 'about').trim() };
	const postId = sent.about ? await findAbout(db, sent.about) : null;
	if (postId === undefined) return { ...sent, why: 'about' as const };
	const pictures = await readPictures(form, me);
	if ('why' in pictures) return { ...sent, ...pictures };
	const read = readComment(sent.text, pictures.added.length + pictures.kept.length);
	return 'why' in read ? { ...sent, ...read } : { body: read.body, postId, pictures };
}

/** What a post of the wall says. */
export interface Post {
	body: string;
	/** The problem or the idea it is about. */
	postId?: number | null;
}

/** Gives its number. */
export async function addFeedPost(
	db: Database,
	me: string,
	{ body, postId = null }: Post,
	pictures: ReadyPicture[] = [],
	now = new Date()
): Promise<number> {
	return db.transaction(async (step) => {
		await eraseRemoved(step, now);
		const [made] = await step
			.insert(feedPost)
			.values({ authorId: me, body, postId, createdAt: now })
			.returning({ id: feedPost.id });
		if (!made) throw new Error('The post was not kept');
		await savePictures(step, { feedPostId: made.id }, pictures);
		return made.id;
	});
}

/** False when it is not theirs, or not there any more. */
export async function editFeedPost(
	db: Database,
	me: string,
	id: number,
	{ body, postId = null }: Post,
	pictures?: SentPictures,
	now = new Date()
): Promise<boolean> {
	const mine = and(eq(feedPost.id, id), eq(feedPost.authorId, me), isNull(feedPost.removedAt));
	return db.transaction(async (step) => {
		const [found] = await step
			.select({ body: feedPost.body, postId: feedPost.postId })
			.from(feedPost)
			.where(mine);
		if (!found) return false;
		const changed = pictures ? await changePictures(step, { feedPostId: id }, pictures) : false;
		if (changed || found.body !== body || found.postId !== postId) {
			await step.update(feedPost).set({ body, postId, editedAt: now }).where(mine);
		}
		return true;
	});
}

/** False when the post is not there any more. */
export async function addFeedComment(
	db: Database,
	me: string,
	feedPostId: number,
	body: string,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		await eraseRemoved(step, now);
		if (!(await hasPost(step, feedPostId))) return false;
		await step.insert(feedComment).values({ feedPostId, authorId: me, body, createdAt: now });
		return true;
	});
}

/** False when it is not theirs, or not there any more. */
export async function editFeedComment(
	db: Database,
	me: string,
	id: number,
	body: string,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(feedComment)
		.set({
			body,
			// The same words again are no change.
			editedAt: sql`case when ${feedComment.body} = ${body} then ${feedComment.editedAt} else ${now.toISOString()}::timestamptz end`
		})
		.where(and(eq(feedComment.id, id), eq(feedComment.authorId, me), isNull(feedComment.removedAt)))
		.returning({ id: feedComment.id });
	return done.length > 0;
}

/**
 * Takes a post, with its comments, or a comment off the wall. Theirs, or anyone's for who leads the
 * team: the activity log has that. False when they may not, or when it is gone already.
 */
export async function removeFromFeed(
	db: Database,
	{ id: me, role }: Teammate,
	what: Written,
	id: number,
	now = new Date()
): Promise<boolean> {
	const table = TABLES[what];
	return db.transaction(async (step) => {
		await eraseRemoved(step, now);
		const [gone] = await step
			.update(table)
			.set({ removedAt: now, removedBy: me })
			.where(
				and(
					eq(table.id, id),
					isNull(table.removedAt),
					leads(role) ? undefined : eq(table.authorId, me)
				)
			)
			.returning({ authorId: table.authorId });
		if (!gone) return false;
		if (gone.authorId !== me) {
			const made = { what: 'feed', aboutId: gone.authorId, name: what } as const;
			await keepChange(step, { id: me }, { ...made, before: String(id), after: 'removed' }, now);
		}
		return true;
	});
}

/** Undo. False when it is too late, or when someone else removed it. */
export async function putBackInFeed(
	db: Database,
	me: string,
	what: Written,
	id: number,
	now = new Date()
): Promise<boolean> {
	const table = TABLES[what];
	return db.transaction(async (step) => {
		const done = await step
			.update(table)
			.set({ removedAt: null, removedBy: null })
			.where(and(eq(table.id, id), canPutBack(table, me, now)))
			.returning({ id: table.id });
		if (done.length === 0) return false;
		// The log keeps its line, and says that it is back.
		await step
			.update(change)
			.set({ after: 'back' })
			.where(and(eq(change.what, 'feed'), eq(change.name, what), eq(change.before, String(id))));
		return true;
	});
}

/** "Like", or not any more. False when the post is gone. */
export async function setLike(
	db: Database,
	personId: string,
	feedPostId: number,
	wanted: boolean,
	now = new Date()
): Promise<boolean> {
	if (!(await hasPost(db, feedPostId))) return false;
	if (wanted) {
		await db
			.insert(feedLike)
			.values({ feedPostId, personId, createdAt: now })
			.onConflictDoNothing();
	} else {
		await db
			.delete(feedLike)
			.where(and(eq(feedLike.feedPostId, feedPostId), eq(feedLike.personId, personId)));
	}
	return true;
}

/** Puts a post on top of the wall, in the place of the one that was, or takes it down. */
export async function setPinned(
	db: Database,
	id: number,
	wanted: boolean,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		// One at a time, so that two pinned together do not both stay.
		await step.execute(sql`select pg_advisory_xact_lock(hashtext('feed_post pinned'))`);
		if (!(await hasPost(step, id))) return false;
		await step
			.update(feedPost)
			.set({ pinnedAt: null })
			.where(and(isNotNull(feedPost.pinnedAt), wanted ? undefined : eq(feedPost.id, id)));
		if (wanted) await step.update(feedPost).set({ pinnedAt: now }).where(eq(feedPost.id, id));
		return true;
	});
}

/** The posts of the hub that these are about: only what everyone can see. */
export async function readLinked(db: Database, ids: number[]): Promise<Map<number, LinkedPost>> {
	if (ids.length === 0) return new Map();
	const read = (some: number[]) =>
		db
			.select({
				id: post.id,
				kind: post.kind,
				title: post.title,
				status: post.status,
				releasedIn: post.releasedIn
			})
			.from(post)
			.where(and(inArray(post.id, some), isShown));
	const found = new Map((await read(ids)).map((one) => [one.id, one]));
	for (const id of ids) {
		if (found.has(id)) continue;
		const now = await whereIsNow(db, id);
		const [one] = now ? await read([now.id]) : [];
		if (one) found.set(id, one);
	}
	return found;
}

/** The comments under these posts: the first ones, or all of them where they are asked for. */
async function readUnder(db: Database, me: string, ids: number[], all: number[], now: Date) {
	const placed = db
		.select({
			id: feedComment.id,
			place:
				sql<number>`row_number() over (partition by ${feedComment.feedPostId} order by ${feedComment.createdAt}, ${feedComment.id})`.as(
					'place'
				),
			many: sql<number>`count(*) over (partition by ${feedComment.feedPostId})`.as('many')
		})
		.from(feedComment)
		.where(
			and(
				inArray(feedComment.feedPostId, ids),
				or(isNull(feedComment.removedAt), canPutBack(feedComment, me, now))
			)
		)
		.as('placed');
	return db
		.select({ comment: feedComment, author: person.username, photo: person.photoId })
		.from(feedComment)
		.innerJoin(placed, eq(placed.id, feedComment.id))
		.leftJoin(person, eq(person.id, feedComment.authorId))
		.where(
			or(
				lte(placed.place, FIRST_COMMENTS),
				// "Show all" is not worth it for one more.
				lte(placed.many, FIRST_COMMENTS + 1),
				all.length > 0 ? inArray(feedComment.feedPostId, all) : undefined
			)
		)
		.orderBy(asc(feedComment.createdAt), asc(feedComment.id));
}

/** The wall as its address asks for it: the pinned post, then the newest first. */
export async function readFeed(
	db: Database,
	{ id: me }: Pick<Teammate, 'id'>,
	{ rows, post: only, all }: FeedPlace,
	now = new Date()
): Promise<{ posts: FeedPost[]; more: boolean }> {
	const found = await db
		.select({ post: feedPost, author: person.username, photo: person.photoId, role: person.role })
		.from(feedPost)
		.leftJoin(person, eq(person.id, feedPost.authorId))
		.where(
			and(
				or(isNull(feedPost.removedAt), canPutBack(feedPost, me, now)),
				only ? eq(feedPost.id, only) : undefined
			)
		)
		.orderBy(sql`${feedPost.pinnedAt} is null`, desc(feedPost.createdAt), desc(feedPost.id))
		.limit(rows + 1);
	const shown = found.slice(0, rows);
	const ids = shown.map((one) => one.post.id);
	if (ids.length === 0) return { posts: [], more: false };

	const [team, linked, pictures, likes, counted, comments] = await Promise.all([
		db.select({ username: person.username }).from(person).where(inArray(person.role, TEAM)),
		readLinked(db, [...new Set(shown.flatMap((one) => one.post.postId ?? []))]),
		readPictureRows(db, inArray(picture.feedPostId, ids)),
		db
			.select({ id: feedLike.feedPostId, personId: person.id, username: person.username })
			.from(feedLike)
			.innerJoin(person, eq(person.id, feedLike.personId))
			.where(inArray(feedLike.feedPostId, ids))
			.orderBy(asc(feedLike.createdAt), asc(person.username)),
		db
			.select({ id: feedComment.feedPostId, comments: count() })
			.from(feedComment)
			.where(and(inArray(feedComment.feedPostId, ids), isNull(feedComment.removedAt)))
			.groupBy(feedComment.feedPostId),
		readUnder(db, me, ids, only ? ids : all, now)
	]);
	const names = new Set(team.map(({ username }) => username.toLowerCase()));

	/** What is the same for both. Nothing of what was removed goes to the page. */
	const written = (
		one: typeof feedPost.$inferSelect | typeof feedComment.$inferSelect,
		author: string | null,
		photo: string | null
	) => {
		const removed = one.removedAt !== null;
		const mine = one.authorId === me;
		return {
			id: one.id,
			author,
			photo,
			mine,
			written: removed ? [] : markNames(readWritten(one.body), names),
			typed: mine && !removed ? one.body : '',
			createdAt: one.createdAt,
			edited: one.editedAt !== null,
			removed
		};
	};
	return {
		posts: shown.map(({ post: one, author, photo, role }): FeedPost => {
			const its = written(one, author, photo);
			const liking = likes.filter((like) => like.id === one.id);
			return {
				...its,
				role: isTeam(role ?? undefined) ? role : null,
				pictures: its.removed ? [] : pictures.filter((each) => each.feedPostId === one.id),
				about: its.removed ? undefined : linked.get(one.postId ?? 0),
				pinned: one.pinnedAt !== null,
				likes: liking.map(({ username }) => username),
				liked: liking.some(({ personId }) => personId === me),
				comments: counted.find((each) => each.id === one.id)?.comments ?? 0,
				shown: its.removed
					? []
					: comments
							.filter((each) => each.comment.feedPostId === one.id)
							.map((each): FeedComment => written(each.comment, each.author, each.photo))
			};
		}),
		more: found.length > rows
	};
}

/** A picture of the wall: for the team, and for whoever sent it, who has it in their data. */
export async function readFeedPicture(
	db: Database,
	id: string,
	size: PictureSize,
	{ id: me, role }: Pick<Teammate, 'id' | 'role'>
): Promise<Uint8Array | undefined> {
	const [found] = await db
		.select({ file: picture[size] })
		.from(picture)
		.innerJoin(feedPost, eq(feedPost.id, picture.feedPostId))
		.where(
			and(
				eq(picture.id, id),
				isNull(feedPost.removedAt),
				isTeam(role) ? undefined : eq(feedPost.authorId, me)
			)
		);
	return found?.file;
}

/** What people wrote and is there, for the news: someone else's comments on their posts, and their name. */
const saidTo = ({ id: me, username }: Teammate) => sql`(
	select wall.id as feed_post_id, said.created_at as at, said.author_id,
		case when wall.author_id = ${me} then 'commented' else 'named' end as what
	from ${feedComment} as said join ${feedPost} as wall on wall.id = said.feed_post_id
	where said.removed_at is null and (wall.author_id = ${me} or said.body ~* ${namedAs(username)})
	union all
	select wall.id, wall.created_at, wall.author_id, 'named'
	from ${feedPost} as wall
	where wall.body ~* ${namedAs(username)}
) as said`;

const EXCERPT = 120;

/**
 * What the bell says of the wall, one line for each post: someone commented on theirs, or named them.
 * Like the rest of the bell, it is read from what is there. With `between`, only what came between two
 * moments and was not read since.
 */
export async function readFeedNews(
	db: Database,
	me: Teammate,
	between?: { after: Date; until: Date }
): Promise<FeedNews[]> {
	if (!isTeam(me.role)) return [];
	const at = sql`said.at`;
	const unread = sql<boolean>`said.at > greatest(${feedRead.at}, (select all_read_at from ${person} where id = ${me.id}), '-infinity')`;
	const found = await db
		.selectDistinctOn([feedPost.id], {
			id: feedPost.id,
			// Enough to fill the line once the signs of the formatting are gone.
			body: sql<string>`left(${feedPost.body}, ${sql.raw(String(3 * EXCERPT))})`,
			by: person.username,
			what: sql<FeedNews['what']>`said.what`,
			at: at.mapWith(feedRead.at),
			unread
		})
		.from(saidTo(me))
		.innerJoin(feedPost, eq(feedPost.id, sql`said.feed_post_id`))
		.leftJoin(person, eq(person.id, sql`said.author_id`))
		.leftJoin(feedRead, and(eq(feedRead.feedPostId, feedPost.id), eq(feedRead.personId, me.id)))
		.where(
			and(
				isNull(feedPost.removedAt),
				sql`said.author_id is distinct from ${me.id}`,
				...(between
					? [
							unread,
							sql`${at} > ${between.after.toISOString()} and ${at} <= ${between.until.toISOString()}`
						]
					: [])
			)
		)
		.orderBy(feedPost.id, desc(at));
	return found
		.map(({ body, ...one }) => ({
			...one,
			kind: 'feed' as const,
			title: plainText(body).slice(0, EXCERPT)
		}))
		.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** Who may have such news, for local chat: whose post it is, and whoever is named in it. */
export const toldByFeed = (lately: (when: SQL) => SQL): SQL => sql`
	select said.created_at, wall.author_id
	from ${feedComment} as said join ${feedPost} as wall on wall.id = said.feed_post_id
	where ${lately(sql`said.created_at`)}
	union all
	select said.created_at, someone.id
	from (
		select created_at, body from ${feedComment} where ${lately(sql`created_at`)}
		union all
		select created_at, body from ${feedPost} where ${lately(sql`created_at`)}
	) as said
	join ${person} as someone on strpos(lower(said.body), '@' || lower(someone.username)) > 0
	where someone.role in ${TEAM}`;

/** They read that post of the wall, as it was then. */
export async function markFeedRead(
	db: Database,
	personId: string,
	feedPostId: number,
	at: Date
): Promise<void> {
	if ((await db.$count(feedPost, eq(feedPost.id, feedPostId))) === 0) return;
	await db
		.insert(feedRead)
		.values({ feedPostId, personId, at })
		.onConflictDoUpdate({
			target: [feedRead.feedPostId, feedRead.personId],
			// A page left open since yesterday takes nothing back.
			set: { at: sql`greatest(${feedRead.at}, excluded.at)` }
		});
}

/** What someone wrote on the wall, for them to keep. Nothing for who never wrote there. */
export async function collectFeed(db: Database, me: string, site: string) {
	const address = (id: number) => `${site}/feed?post=${String(id)}`;
	const [posts, comments, likes] = await Promise.all([
		db
			.select()
			.from(feedPost)
			.where(and(eq(feedPost.authorId, me), isNull(feedPost.removedAt)))
			.orderBy(asc(feedPost.id)),
		db
			.select({ comment: feedComment })
			.from(feedComment)
			.innerJoin(feedPost, eq(feedPost.id, feedComment.feedPostId))
			.where(
				and(eq(feedComment.authorId, me), isNull(feedComment.removedAt), isNull(feedPost.removedAt))
			)
			.orderBy(asc(feedComment.id)),
		db
			.select({ id: feedLike.feedPostId, on: feedLike.createdAt })
			.from(feedLike)
			.innerJoin(feedPost, eq(feedPost.id, feedLike.feedPostId))
			.where(and(eq(feedLike.personId, me), isNull(feedPost.removedAt)))
			.orderBy(asc(feedLike.createdAt))
	]);
	if (posts.length + comments.length + likes.length === 0) return undefined;
	const ids = posts.map(({ id }) => id);
	const pictures = ids.length ? await readPictureRows(db, inArray(picture.feedPostId, ids)) : [];
	return {
		posts: posts.map(({ id, body, postId, createdAt, editedAt }) => ({
			address: address(id),
			writtenOn: createdAt,
			changedOn: editedAt,
			body,
			aboutPostNumber: postId,
			pictures: pictures
				.filter((one) => one.feedPostId === id)
				.map((one) => `${site}/pictures/${one.id}/large`)
		})),
		comments: comments.map(({ comment: { feedPostId, body, createdAt, editedAt } }) => ({
			under: address(feedPostId),
			writtenOn: createdAt,
			changedOn: editedAt,
			body
		})),
		likes: likes.map(({ id, on }) => ({ address: address(id), likedOn: on }))
	};
}

/** Before an account is deleted: what they had removed goes with it, the rest stays without a name. */
export async function forgetInFeed(db: Database, me: string): Promise<void> {
	for (const table of [feedPost, feedComment]) {
		await db.delete(table).where(and(eq(table.authorId, me), isNotNull(table.removedAt)));
	}
}
