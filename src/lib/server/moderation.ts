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
	ne,
	or,
	sql
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { boardOf, type Kind, type PictureRow, type PostRow } from '../board.ts';
import type { IssueLine } from '../github.ts';
import type { Label } from '../labels.ts';
import { en } from '../i18n/en.ts';
import {
	daysSince,
	IN_QUEUE,
	UNMERGE_LASTS,
	type Decided,
	type Double,
	type MergedPost
} from '../moderation.ts';
import { canUndo } from '../progress.ts';
import type { ReportLine } from '../reports.ts';
import { can, type Holder } from '../roles.ts';
import { isOnTheWayOf, isShown, readPost, readRows, type PostPage } from './board.ts';
import { readOneComment, type OneComment } from './comments.ts';
import type { Database } from './db/index.ts';
import { comment, decision, follow, lookAlike, person, picture, post, vote } from './db/schema.ts';
import { isFrozen } from './freeze.ts';
import { issueFollows, readIssue } from './github/issues.ts';
import { moveWork, moveWorkBack } from './giving.ts';
import { aboutComment, aboutPost, setCommentHidden, setPostHidden } from './hiding.ts';
import { readLabels, readLabelsOf } from './labels.ts';
import { readPictureRows } from './pictures.ts';
import { asComment, asTyped } from './posting.ts';
import {
	answerReports,
	moveReports,
	moveReportsBack,
	readReports,
	readWaitingReports,
	type ReportedThing,
	type SeenThing
} from './reports.ts';
import { readSettings } from './settings.ts';
import type { Person } from './sign-in/sessions.ts';
import { isFromTeam, signedBy } from './signed.ts';
import { versionOf } from './tasks.ts';
import { readLooksAdult, readNamed, readReady, readSpam, readUnexplained } from './to-decide.ts';

// What moderators decide (docs/SPEC.md, section 7.1). Nothing is thrown away: a post that waits, was
// refused or was merged stays in its table, and only "hidden" says why the lists do not have it. So
// each decision can be taken back. What is hidden later, from the page of a post: hiding.ts.

const isOpen = isNull(decision.undoneAt);

/** Whoever decides. */
type By = Pick<Person, 'id' | 'rights'>;
/** The same, where it matters who answers for the team. */
type Moderator = Pick<Person, 'id' | 'rights' | 'role'>;

/** Does what this person posts wait for a moderator, and may they post at all? */
export async function readHold(
	db: Database,
	personId: string,
	now = new Date()
): Promise<{ held: boolean; full: boolean }> {
	const [[who], settings] = await Promise.all([
		db
			.select({ role: person.role, born: person.born, paymentInfo: person.paymentInfo })
			.from(person)
			.where(eq(person.id, personId)),
		readSettings(db)
	]);
	const theirs = eq(post.authorId, personId);
	// An account nobody knows the age of never waits: the object in Second Life may not say it.
	const isNew =
		who?.role === 'resident' &&
		who.paymentInfo === false &&
		who.born !== null &&
		daysSince(who.born, now) < settings['hold-days'];
	if (!isNew) return { held: false, full: false };
	const [known] = await db
		.select({ published: count() })
		.from(decision)
		.innerJoin(post, eq(post.id, decision.postId))
		// One that the team hid since says nothing good about them.
		.where(
			and(
				theirs,
				eq(decision.what, 'publish'),
				isOpen,
				sql`${post.hidden} is distinct from 'rejected'`
			)
		);
	if (known && known.published > 0) return { held: false, full: false };
	const waiting = await db.$count(post, and(theirs, eq(post.hidden, 'held')));
	return { held: true, full: waiting >= settings['most-waiting'] };
}

const other = alias(post, 'other');

/** How much of the shorter title the other one says too: those pairs are quick to decide. */
const sameTitle = sql`(
	select count(*) from unnest(${post.titleWords}) as word where word = any(${other.titleWords})
) / greatest(1.0, least(cardinality(${post.titleWords}), cardinality(${other.titleWords})))`;

/** The pairs nobody looked at yet, both in the lists: all of them, or those of one post. The closest first. */
function openPairs(db: Database, id?: number) {
	const apart = and(
		eq(decision.what, 'separate'),
		isOpen,
		or(
			and(eq(decision.postId, lookAlike.postId), eq(decision.otherId, lookAlike.otherId)),
			and(eq(decision.postId, lookAlike.otherId), eq(decision.otherId, lookAlike.postId))
		)
	);
	return db
		.select({
			id: lookAlike.postId,
			title: post.title,
			otherId: lookAlike.otherId,
			otherTitle: other.title,
			shared: lookAlike.shared,
			why: lookAlike.why,
			imported: sql<boolean>`${post.source} is not null`
		})
		.from(lookAlike)
		.innerJoin(post, and(eq(post.id, lookAlike.postId), isShown))
		.innerJoin(other, and(eq(other.id, lookAlike.otherId), isNull(other.hidden)))
		.where(
			and(
				sql`not exists (select 1 from ${decision} where ${apart})`,
				id === undefined ? undefined : or(eq(lookAlike.postId, id), eq(lookAlike.otherId, id))
			)
		)
		.orderBy(desc(sameTitle), asc(lookAlike.place), asc(lookAlike.postId));
}

/** The posts that may say the same as this one, for who may merge them. */
export async function readDoubles(db: Database, id: number): Promise<Double[]> {
	const doubles = (await openPairs(db, id)).map((pair) =>
		pair.id === id
			? { id: pair.otherId, title: pair.otherTitle }
			: { id: pair.id, title: pair.title }
	);
	// Each of the two can have been found from the other.
	return [...new Map(doubles.map((one) => [one.id, one])).values()];
}

interface Waiting {
	id: number;
	title: string;
	is: Item['is'];
	pair?: { otherId: number } & InCommon;
	/** Why it may be spam. */
	why?: string;
	/** The picture that may be for adults. */
	pictureId?: string;
	/** The comment that was reported, when it is not the post. */
	commentId?: number | undefined;
}

/**
 * Everything that waits for this person: first what everyone sees and someone reported, then the posts
 * nobody sees yet, the oldest first. The pairs of the import are many: they come after what is new, but
 * before the question whether to do one of them.
 */
async function readWaiting(db: Database, who: Moderator): Promise<Waiting[]> {
	const [reported, held, pairs, spam, adult, unexplained, ready] = await Promise.all([
		can(who, 'moderation') ? readWaitingReports(db, who) : [],
		db
			.select({ id: post.id, title: post.title })
			.from(post)
			.where(eq(post.hidden, 'held'))
			.orderBy(asc(post.createdAt), asc(post.id)),
		can(who, 'merge-duplicates') ? openPairs(db) : [],
		can(who, 'moderation') ? readSpam(db, who) : [],
		can(who, 'moderation') ? readLooksAdult(db) : [],
		can(who, 'approve-posts') ? readUnexplained(db) : [],
		can(who, 'approve-posts') ? readReady(db) : []
	]);
	const doubles = pairs.map(({ id, title, otherId, shared, why, imported }) => {
		return { id, title, is: 'double' as const, pair: { otherId, shared, why }, imported };
	});
	const all: Waiting[] = [
		...reported.map(({ commentId, ...one }) => {
			return { ...one, is: 'reported' as const, commentId: commentId ?? undefined };
		}),
		...held.map((one) => ({ ...one, is: 'new-account' as const })),
		...doubles.filter(({ imported }) => !imported),
		...spam.map((one) => ({ ...one, is: 'spam' as const })),
		...adult.map((one) => ({ ...one, is: 'adult' as const })),
		...unexplained.map((one) => ({ ...one, is: 'closed' as const })),
		...doubles.filter(({ imported }) => imported),
		...ready.map((one) => ({ ...one, is: 'ready' as const }))
	];
	// One question at a time about a post, however many it raises.
	const first = new Map<number, Waiting>();
	for (const one of all) if (!first.has(one.id)) first.set(one.id, one);
	return [...first.values()];
}

/** How much waits for this person, for the header. */
export async function countWaiting(db: Database, who: Moderator): Promise<number> {
	return (await readWaiting(db, who)).length;
}

/** Why two posts are put side by side. */
interface InCommon {
	/** The words both have. */
	shared: string[];
	/** What both say, when the AI found it. */
	why: string | null;
}

/** Two posts side by side: the one that would go, and the one that would stay. */
export interface Pair extends InCommon {
	goes: PostRow;
	stays: PostRow;
}

export type Item =
	/** Someone says what is wrong with it, or with this comment of it. */
	| {
			is: 'reported';
			post: PostPage;
			comment: OneComment | undefined;
			reports: ReportLine[];
			/** Which text it is: an answer is about this one only. */
			version: string | undefined;
	  }
	| { is: 'new-account'; post: PostPage; days: number | null }
	| { is: 'double'; pair: Pair }
	/** The AI says why it may be spam. */
	| { is: 'spam'; post: PostPage; why: string }
	/** The AI says that this picture may be for adults. */
	| { is: 'adult'; post: PostPage; picture: PictureRow }
	/** Its issue was closed on GitHub: why not? */
	| { is: 'closed'; post: PostPage; issue: IssueLine | undefined }
	/** Many residents want it. The bugfix freeze can keep it from starting. */
	| { is: 'ready'; post: PostPage; labels: Label[]; frozen: boolean };

export interface Queue {
	count: number;
	now: { id: number; item: Item } | undefined;
	/** The title of the one after it. */
	next: string | undefined;
}

/**
 * The moderation queue, at the post to decide about. Those that were skipped come last, in the order
 * they were skipped.
 */
export async function readQueue(
	db: Database,
	by: Moderator,
	skipped: number[] = [],
	now = new Date()
): Promise<Queue> {
	const waiting = await readWaiting(db, by);
	const turn = (id: number) => skipped.lastIndexOf(id);
	const [first, second] = waiting.toSorted((a, b) => turn(a.id) - turn(b.id));
	const item = first && (await readItem(db, first, by, now));
	return {
		count: waiting.length,
		now: first && item && { id: first.id, item },
		next: second?.title
	};
}

async function readItem(
	db: Database,
	{ id, is, pair, why, pictureId, commentId }: Waiting,
	by: By,
	now: Date
): Promise<Item | undefined> {
	if (pair) {
		const found = await readPair(db, id, pair.otherId, by.id, pair);
		return found && { is: 'double', pair: found };
	}
	// Before the text: when it changes in between, the answer is refused rather than given to a text
	// nobody saw.
	const version = is === 'reported' ? await readVersion(db, { postId: id, commentId }) : undefined;
	const [found] = await db
		.select({ kind: post.kind, born: person.born })
		.from(post)
		.leftJoin(person, eq(person.id, post.authorId))
		.where(eq(post.id, id));
	const read = found && (await readPost(db, boardOf(found.kind), id, by.id, true));
	if (!read) return undefined;
	if (is === 'reported') {
		const [reports, comment] = await Promise.all([
			readReports(db, { postId: id, commentId }),
			commentId ? readOneComment(db, commentId) : undefined
		]);
		return { is, post: read, comment, reports, version };
	}
	if (is === 'closed') return { is, post: read, issue: await readIssue(db, id, by, now) };
	if (is === 'ready') {
		const [all, has, frozen] = await Promise.all([
			readLabels(db),
			readLabelsOf(db, id),
			isFrozen(db, id, now)
		]);
		return { is, post: read, labels: all.filter((label) => has.includes(label.id)), frozen };
	}
	if (why) return { is: 'spam', post: read, why };
	if (pictureId) {
		const [seen] = await readPictureRows(db, eq(picture.id, pictureId));
		return seen && { is: 'adult', post: read, picture: seen };
	}
	return { is: 'new-account', post: read, days: found.born ? daysSince(found.born, now) : null };
}

/**
 * Two posts that everyone sees. The one the team already works on stays; else the one with the most
 * votes, then the oldest.
 */
export async function readPair(
	db: Database,
	one: number,
	two: number,
	viewer: string,
	{ shared, why }: InCommon = { shared: [], why: null }
): Promise<Pair | undefined> {
	if (one === two) return undefined;
	const rows = await readRows(db, viewer, and(inArray(post.id, [one, two]), isShown));
	const [stays, goes] = rows.sort(
		(a, b) =>
			Number(b.status !== 'new') - Number(a.status !== 'new') || b.votes - a.votes || a.id - b.id
	);
	return stays && goes && { goes, stays, shared, why };
}

/** Keeps a decision, and gives what the page says about it. */
async function decide(
	step: Database,
	made: typeof decision.$inferInsert
): Promise<Decided | undefined> {
	const [added] = await step.insert(decision).values(made).returning({ id: decision.id });
	return added && readDecided(step, added.id);
}

async function readDecided(db: Database, id: number): Promise<Decided | undefined> {
	const writerId = sql`case
		when ${decision.commentId} is null then ${post.authorId} else ${comment.authorId}
	end`;
	const [found] = await db
		.select({
			id: decision.id,
			what: sql<Decided['what']>`${decision.what}`,
			post: { id: post.id, title: post.title },
			other: { id: other.id, title: other.title },
			hasAuthor: sql<boolean>`${post.authorId} is not null`,
			commentId: decision.commentId,
			username: person.username,
			role: person.role,
			byTeam: sql<boolean>`coalesce(${comment.byTeam}, ${post.byTeam})`
		})
		.from(decision)
		.innerJoin(post, eq(post.id, decision.postId))
		.leftJoin(other, eq(other.id, decision.otherId))
		.leftJoin(comment, eq(comment.id, decision.commentId))
		.leftJoin(person, eq(person.id, writerId))
		.where(eq(decision.id, id));
	if (!found) return undefined;
	const { username, role, byTeam, commentId, ...decided } = found;
	const isHidden = ['hide', 'hide-comment', 'reject'].includes(decided.what);
	const writer =
		isHidden && username && !isFromTeam({ role, byTeam }) ? { username, commentId } : null;
	return { ...decided, writer };
}

/** "Publish" or "Reject". Nothing when someone else just decided. */
export async function decideHeld(
	db: Database,
	by: By,
	id: number,
	what: 'publish' | 'reject',
	now = new Date()
): Promise<Decided | undefined> {
	return db.transaction(async (step) => {
		const done = await step
			.update(post)
			.set({ hidden: what === 'publish' ? null : 'rejected' })
			.where(and(eq(post.id, id), eq(post.hidden, 'held')))
			.returning({ id: post.id });
		if (done.length === 0) return undefined;
		return decide(step, { postId: id, what, personId: by.id, createdAt: now });
	});
}

/** Both posts, held until the end of the change. Nothing when one of them is not in the lists. */
async function holdBoth(step: Database, one: number, two: number) {
	const found = await step
		.select()
		.from(post)
		.where(and(inArray(post.id, [one, two]), isShown))
		// Always in the same order, so that two moderators never wait for each other.
		.orderBy(asc(post.id))
		.for('update');
	const [a, b] = [found.find((row) => row.id === one), found.find((row) => row.id === two)];
	return a && b && one !== two ? { a, b } : undefined;
}

/** "Keep separate": nobody is asked about these two again. */
export async function keepApart(
	db: Database,
	by: By,
	id: number,
	otherId: number,
	now = new Date()
): Promise<Decided | undefined> {
	return db.transaction(async (step) => {
		if (!(await holdBoth(step, id, otherId))) return undefined;
		const made = { postId: id, otherId, what: 'separate' as const };
		return decide(step, { ...made, personId: by.id, createdAt: now });
	});
}

/** "Not yet": the queue asks again once as many more residents want it. */
export async function putOff(
	db: Database,
	by: By,
	id: number,
	now = new Date()
): Promise<Decided | undefined> {
	return db.transaction(async (step) => {
		const [found] = await step
			.select({ id: post.id })
			.from(post)
			.where(and(eq(post.id, id), isShown, inArray(post.status, ['new', 'review'])))
			.for('update');
		if (!found) return undefined;
		return decide(step, { postId: id, what: 'not-yet', personId: by.id, createdAt: now });
	});
}

/** Whether this person is still asked: someone else may have answered meanwhile. */
const asksSpam = async (db: Database, by: Moderator, id: number) =>
	(await readSpam(db, by)).some((one) => one.id === id);

/** "Hide this post", of one that may be spam: the same as from its page. */
export async function hideSpam(
	db: Database,
	by: Moderator,
	id: number,
	now = new Date()
): Promise<Decided | undefined> {
	const about = (await asksSpam(db, by, id)) && (await readNamed(db, id));
	if (!about) return undefined;
	const done = await setPostHidden(db, by, boardOf(about.kind), id, true, now);
	return done === 'done' ? readHiding(db, by, { postId: id }) : undefined;
}

/** What this person just hid. */
async function readHiding(
	db: Database,
	by: By,
	{ postId, commentId }: ReportedThing
): Promise<Decided | undefined> {
	const it = commentId
		? and(eq(decision.commentId, commentId), eq(decision.what, 'hide-comment'))
		: and(eq(decision.postId, postId), eq(decision.what, 'hide'));
	const [made] = await db
		.select({ id: decision.id })
		.from(decision)
		.where(and(it, eq(decision.personId, by.id), isOpen))
		.orderBy(desc(decision.id))
		.limit(1);
	return made && readDecided(db, made.id);
}

/** Which text of it is there now. Held until the end of the change, for an answer. */
async function readVersion(
	db: Database,
	{ postId, commentId }: ReportedThing,
	hold = false
): Promise<string | undefined> {
	const read = commentId
		? db.select({ editedAt: comment.editedAt }).from(comment).where(eq(comment.id, commentId))
		: db.select({ editedAt: post.editedAt }).from(post).where(eq(post.id, postId));
	const [found] = await (hold ? read.for('update') : read);
	return found && versionOf(found);
}

/**
 * The same as for spam: someone else may have answered meanwhile. Its author may have changed it too, and
 * then the moderator did not see what it says.
 */
async function asksReport(
	step: Database,
	by: Moderator,
	about: SeenThing
): Promise<boolean | 'edited'> {
	const { postId, commentId, version } = about;
	const latest = await readVersion(step, about, true);
	const waits = (await readWaitingReports(step, by)).some(
		(one) => one.id === postId && one.commentId === (commentId ?? null)
	);
	return waits && version !== undefined && version !== latest ? 'edited' : waits;
}

/** "Hide this post", or "Hide this comment", of what someone reported: the same as from its page. */
export async function hideReported(
	db: Database,
	by: Moderator,
	about: SeenThing,
	now = new Date()
): Promise<Decided | 'edited' | undefined> {
	const { postId, commentId } = about;
	return db.transaction(async (step) => {
		const asks = await asksReport(step, by, about);
		if (asks !== true) return asks || undefined;
		const found = await readNamed(step, postId);
		if (!found) return undefined;
		const done = commentId
			? await setCommentHidden(step, by, postId, commentId, true, now)
			: await setPostHidden(step, by, boardOf(found.kind), postId, true, now);
		return done === 'done' ? readHiding(step, by, about) : undefined;
	});
}

/** "It's fine", of what someone reported. It is asked about again when someone else reports it. */
export async function keepReported(
	db: Database,
	by: Moderator,
	about: SeenThing,
	now = new Date()
): Promise<Decided | 'edited' | undefined> {
	return db.transaction(async (step) => {
		const asks = await asksReport(step, by, about);
		if (asks !== true) return asks || undefined;
		const { postId, commentId } = about;
		const what = commentId ? ('keep-comment' as const) : ('keep' as const);
		const made = await decide(step, { postId, commentId, what, personId: by.id, createdAt: now });
		if (made) await answerReports(step, { postId, commentId }, made.id);
		return made;
	});
}

/** "Mark it 18+", of what someone reported: all its pictures, and then it can stay. */
export async function markReported(
	db: Database,
	by: Moderator,
	about: SeenThing,
	now = new Date()
): Promise<Decided | 'edited' | undefined> {
	return db.transaction(async (step) => {
		const asks = await asksReport(step, by, about);
		if (asks !== true) return asks || undefined;
		const { postId, commentId } = about;
		const its = commentId ? eq(picture.commentId, commentId) : eq(picture.postId, postId);
		const marked = await step
			.update(picture)
			.set({ adult: true })
			.where(and(its, eq(picture.adult, false)))
			.returning({ id: picture.id });
		// Somebody marked them meanwhile.
		if (marked.length === 0) return undefined;
		await keepReported(step, by, about, now);
		let made: Decided | undefined;
		for (const { id: pictureId } of marked) {
			const one = { postId, what: 'adult' as const, pictureId };
			made = await decide(step, { ...one, personId: by.id, createdAt: now });
		}
		return made;
	});
}

/** "It's fine", of a post that may be spam: nobody is asked again. */
export async function notSpam(
	db: Database,
	by: Moderator,
	id: number,
	now = new Date()
): Promise<Decided | undefined> {
	if (!(await asksSpam(db, by, id))) return undefined;
	return decide(db, { postId: id, what: 'not-spam', personId: by.id, createdAt: now });
}

/** "Mark it 18+", or "It's fine", of a picture that may be for adults. */
export async function decidePicture(
	db: Database,
	by: By,
	id: number,
	pictureId: string,
	what: 'adult' | 'not-adult',
	now = new Date()
): Promise<Decided | undefined> {
	return db.transaction(async (step) => {
		// Still asked, as for spam.
		const asked = (await readLooksAdult(step)).some(
			(one) => one.id === id && one.pictureId === pictureId
		);
		if (!asked) return undefined;
		if (what === 'adult') {
			await step.update(picture).set({ adult: true }).where(eq(picture.id, pictureId));
		}
		return decide(step, { postId: id, what, pictureId, personId: by.id, createdAt: now });
	});
}

/**
 * Merges a post into another one: its votes, its comments and whoever follows it go there, and what
 * it says becomes a comment there, with its pictures. The post itself stays, hidden, for Undo.
 */
export async function mergePosts(
	db: Database,
	by: By,
	id: number,
	into: number,
	now = new Date()
): Promise<Decided | undefined> {
	return db.transaction(async (step) => {
		const both = await holdBoth(step, id, into);
		if (!both) return undefined;
		const { a: goes, b: stays } = both;
		await moveWork(step, id, into, by, now);
		await step.update(post).set({ hidden: 'merged', mergedInto: into }).where(eq(post.id, id));

		// Who had put the star out here hears nothing from there either, unless they already do.
		await step.execute(sql`
			insert into ${follow} (post_id, person_id, wanted, came_from, created_at)
			select ${into}, person_id, false, ${id}, ${now.toISOString()}::timestamptz
			from ${follow}
			where post_id = ${id} and not wanted and person_id is distinct from ${stays.authorId}
				and person_id not in (select person_id from ${vote} where post_id = ${into})
			on conflict do nothing`);
		// From now on: what happened there before is no news for them.
		await step.execute(sql`
			insert into ${vote} (post_id, person_id, came_from, created_at)
			select ${into}, person_id, ${id}, ${now.toISOString()}::timestamptz
			from ${vote} where post_id = ${id}
			on conflict do nothing`);
		const voted = sql`(select person_id from ${vote} where post_id = ${into})`;
		await step.execute(sql`
			insert into ${follow} (post_id, person_id, wanted, came_from, created_at)
			select ${into}, id, true, ${id}, ${now.toISOString()}::timestamptz
			from ${person}
			where (id in (select person_id from ${follow} where post_id = ${id} and wanted)
					or (id = ${goes.authorId}
						and id not in (select person_id from ${follow} where post_id = ${id})))
				and id not in ${voted} and id is distinct from ${stays.authorId}
			on conflict do nothing`);

		await step
			.update(post)
			.set({ oldVotes: sql`${post.oldVotes} + ${goes.oldVotes}` })
			.where(eq(post.id, into));

		await step
			.update(comment)
			.set({ postId: into, cameFrom: sql`coalesce(${comment.cameFrom}, ${id})` })
			.where(eq(comment.postId, id));
		const details = {
			body: goes.body,
			steps: goes.steps ?? '',
			viewer: goes.viewer ?? '',
			why: goes.why ?? ''
		};
		const [said] = await step
			.insert(comment)
			.values({
				postId: into,
				authorId: goes.authorId,
				// Signed like the post. The number it had there stays with the post.
				source: goes.source,
				byTeam: goes.byTeam,
				sourceAccount: goes.sourceAccount,
				// English, the language the residents share.
				body: `**${asTyped(goes.title)}**\n\n${asComment(details, en.post)}`,
				createdAt: goes.createdAt
			})
			.returning({ id: comment.id });
		if (!said) throw new Error('The database kept no comment');
		await step
			.update(picture)
			.set({ postId: null, commentId: said.id })
			.where(eq(picture.postId, id));
		await moveReports(step, id, said.id);

		await issueFollows(step, id, 'merged');
		return decide(step, {
			postId: id,
			otherId: into,
			what: 'merge',
			commentId: said.id,
			personId: by.id,
			createdAt: now
		});
	});
}

/** This post, and those that were merged into it before. */
export const family = (id: number) => sql`(
	with recursive family as (
		select id from ${post} where id = ${id}
		union
		select merged.id from ${post} as merged join family on merged.merged_into = family.id
	) select id from family
)`;

async function unmerge(
	step: Database,
	id: number,
	from: number,
	{ commentId, createdAt }: typeof decision.$inferSelect
) {
	const [back] = await step
		.update(post)
		.set({ hidden: null, mergedInto: null })
		.where(eq(post.id, id))
		.returning({ status: post.status, oldVotes: post.oldVotes });
	if (back) {
		await issueFollows(step, id, back.status, createdAt);
		await step
			.update(post)
			.set({ oldVotes: sql`${post.oldVotes} - ${back.oldVotes}` })
			.where(eq(post.id, from));
	}
	await moveWorkBack(step, id, from);
	// Someone who had also voted for another post merged there keeps a vote there, through that one.
	const others = sql`(select id from ${post} where merged_into = ${from})`;
	const voters = await step
		.delete(vote)
		.where(and(eq(vote.postId, from), eq(vote.cameFrom, id)))
		.returning({ personId: vote.personId });
	const followers = await step
		.delete(follow)
		.where(and(eq(follow.postId, from), eq(follow.cameFrom, id)))
		.returning({ personId: follow.personId });
	const those = (rows: { personId: string }[]) =>
		sql`array[${sql.join(
			rows.map((row) => sql`${row.personId}`),
			sql`, `
		)}]::uuid[]`;
	if (voters.length > 0) {
		await step.execute(sql`
			insert into ${vote} (post_id, person_id, came_from)
			select ${from}, person_id, min(post_id) from ${vote}
			where post_id in ${others} and person_id = any(${those(voters)})
			group by person_id`);
	}
	if (followers.length > 0) {
		await step.execute(sql`
			insert into ${follow} (post_id, person_id, wanted, came_from)
			select ${from}, person_id, bool_or(wanted), min(post_id) from ${follow}
			where post_id in ${others} and person_id = any(${those(followers)})
			group by person_id`);
	}
	if (commentId) {
		await step
			.update(picture)
			.set({ postId: id, commentId: null })
			.where(eq(picture.commentId, commentId));
		await moveReportsBack(step, id, commentId);
		await step.delete(comment).where(eq(comment.id, commentId));
	}
	await step
		.update(comment)
		.set({ postId: id, cameFrom: sql`nullif(${comment.cameFrom}, ${id})` })
		.where(and(eq(comment.postId, from), sql`${comment.cameFrom} in ${family(id)}`));
}

/**
 * Undo. A merge: for 30 days, by whoever may merge. The rest: for an hour, by whoever did it. Nothing
 * when it is too late, or when something else happened to the post since.
 */
export async function undoDecision(
	db: Database,
	by: By,
	id: number,
	now = new Date()
): Promise<Decided | undefined> {
	return db.transaction(async (step) => {
		const [found] = await step
			.select()
			.from(decision)
			.where(and(eq(decision.id, id), isOpen, inArray(decision.what, IN_QUEUE)))
			.for('update');
		if (!found || !mayUndo(found, by, now)) return undefined;
		const { postId, otherId, pictureId, commentId, what } = found;
		let undone = eq(decision.id, id);

		if (what === 'merge') {
			// The post it is in has to be in the lists itself, or the comments are somewhere else.
			const [there] = await step
				.select({ id: post.id })
				.from(post)
				.where(and(eq(post.id, otherId ?? 0), isShown))
				.for('update');
			const [gone] = await step
				.select({ into: post.mergedInto })
				.from(post)
				.where(eq(post.id, postId))
				.for('update');
			if (!there || gone?.into !== there.id) return undefined;
			await unmerge(step, postId, there.id, found);
		} else if (what === 'adult') {
			if (!pictureId) return undefined;
			// With the others of a post that was reported, and with what was said about it.
			undone = sql`${and(
				eq(decision.postId, postId),
				eq(decision.personId, by.id),
				eq(decision.createdAt, found.createdAt),
				isOpen
			)}`;
			const pictures = step.select({ id: decision.pictureId }).from(decision).where(undone);
			await step.update(picture).set({ adult: false }).where(inArray(picture.id, pictures));
		} else if (what === 'hide-comment') {
			// Shown again from its page since.
			const since = and(eq(decision.commentId, commentId ?? 0), aboutComment, isOpen);
			if ((await step.$count(decision, and(since, gt(decision.id, id)))) > 0) return undefined;
			const done = await step
				.update(comment)
				.set({ hiddenAt: null })
				.where(and(eq(comment.id, commentId ?? 0), isNotNull(comment.hiddenAt)))
				.returning({ id: comment.id });
			if (done.length === 0) return undefined;
		} else if (what === 'publish' || what === 'reject' || what === 'hide') {
			// It was hidden or published from its page since: that is where it is changed now. One that is
			// hidden may have been published by the queue before.
			const rest = what === 'hide' ? gt(decision.id, id) : ne(decision.id, id);
			const since = and(eq(decision.postId, postId), aboutPost, isOpen, rest);
			if ((await step.$count(decision, since)) > 0) return undefined;
			const asDecided = what === 'publish' ? isShown : eq(post.hidden, 'rejected');
			const done = await step
				.update(post)
				.set({ hidden: what === 'hide' ? null : 'held' })
				.where(and(eq(post.id, postId), asDecided))
				.returning({ id: post.id });
			if (done.length === 0) return undefined;
		}
		await step.update(decision).set({ undoneAt: now }).where(undone);
		return readDecided(step, id);
	});
}

function mayUndo(
	{ what, personId, createdAt }: typeof decision.$inferSelect,
	by: By,
	now: Date
): boolean {
	if (what !== 'merge') return personId === by.id && canUndo(createdAt, now);
	return can(by, 'merge-duplicates') && now.getTime() - createdAt.getTime() < UNMERGE_LASTS;
}

/** The posts that were merged into this one, the newest first. */
export async function readMerged(
	db: Database,
	id: number,
	who: Holder | undefined,
	now = new Date()
): Promise<MergedPost[]> {
	const found = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			author: person.username,
			role: person.role,
			source: post.source,
			byTeam: post.byTeam,
			createdAt: post.createdAt,
			into: post.mergedInto,
			decision
		})
		.from(post)
		.leftJoin(person, eq(person.id, post.authorId))
		.leftJoin(decision, and(eq(decision.postId, post.id), eq(decision.what, 'merge'), isOpen))
		.where(and(ne(post.id, id), eq(post.hidden, 'merged'), sql`${post.id} in ${family(id)}`))
		.orderBy(desc(post.id));
	return found.map(({ into, decision: made, ...one }) => ({
		id: one.id,
		kind: one.kind,
		title: one.title,
		createdAt: one.createdAt,
		...signedBy(one),
		// One that came with another goes back with it.
		undo: made && into === id && who && mayUndo(made, { ...who, id: '' }, now) ? made.id : null
	}));
}

/** Where a merged post is now. Nothing when it was never merged. */
export async function whereIsNow(
	db: Database,
	id: number
): Promise<{ id: number; kind: Kind } | undefined> {
	const [found] = await db
		.select({ id: post.id, kind: post.kind })
		.from(post)
		.where(and(ne(post.id, id), isShown, isOnTheWayOf(id)));
	return found;
}
