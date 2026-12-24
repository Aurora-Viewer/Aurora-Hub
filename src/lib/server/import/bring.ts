import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { BroughtComment, BroughtPost } from '../../import.ts';
import { readBroughtPost, type Arrived, type Lacking } from '../../importing.ts';
import { isOnTheWayOf } from '../board.ts';
import { giveBackWritten } from '../brought.ts';
import type { Database } from '../db/index.ts';
import { comment, githubAccount, issue, picture, post, postStep } from '../db/schema.ts';
import { readPlace } from '../github/connection.ts';
import { giveIssue, isIts, whoHas } from '../github/issues.ts';
import { everything } from '../posting.ts';
import { wordsToKeep } from '../words.ts';
import { keepCount, whileClosed } from './parts.ts';

// The posts of the boards before the hub (docs/SPEC.md, section 12). One that is new here is added, and
// one that is here already follows what the folder says, except where someone of the hub did something
// since. So the same part can come twice, and a newer folder later. Nobody hears of any of it, and
// nothing is written on GitHub: that is why nothing here goes through posting.ts nor steps.ts.

type Post = typeof post.$inferSelect;

/** Brings some posts, and says what became of each. Nothing on an open hub. */
export async function bringPosts(
	db: Database,
	by: { id: string },
	{ project, posts }: { project: string; posts: unknown[] },
	now = new Date()
): Promise<Arrived[] | undefined> {
	return whileClosed(db, async (step) => {
		const connected = (await readPlace(step))?.project === project;
		const arrived: Arrived[] = [];
		const accounts = new Set<number>();
		for (const given of posts) {
			const read = readBroughtPost(given, now);
			if ('refused' in read) {
				arrived.push({ is: 'refused', why: read.refused });
				continue;
			}
			// One that the database refuses takes nothing with it.
			const one = step.transaction((alone) =>
				bringPost(alone, read.read, connected ? project : undefined, now)
			);
			arrived.push(
				await one.catch((reason: unknown): Arrived => {
					console.error('A post of the import:', reason);
					return { is: 'refused', why: 'failed' };
				})
			);
			for (const { account } of [read.read, ...read.read.comments]) {
				if (account) accounts.add(account);
			}
		}
		await giveBackToLinked(step, [...accounts], now);
		const count = (is: Arrived['is']) => arrived.filter((one) => one.is === is).length;
		await keepCount(step, by, 'brought', { count: count('new'), changed: count('changed') }, now);
		return arrived;
	});
}

/** Those who linked their GitHub account before it came get it back at once: they never link it again. */
async function giveBackToLinked(step: Database, accounts: number[], now: Date): Promise<void> {
	const linked = await step
		.select({ who: githubAccount.personId, account: githubAccount.githubId })
		.from(githubAccount)
		.where(inArray(githubAccount.githubId, accounts));
	for (const { who, account } of linked) await giveBackWritten(step, who, account, now);
}

async function bringPost(
	step: Database,
	given: BroughtPost,
	project: string | undefined,
	now: Date
): Promise<Arrived> {
	const [had] = await step
		.select()
		.from(post)
		.where(and(eq(post.source, given.source), eq(post.sourceNumber, given.number)))
		.for('update');
	const id = had?.id ?? (await addPost(step, given));
	const changed = had
		? [
				await followText(step, had, given),
				await followStatus(step, had, given),
				await followVotes(step, had, given)
			]
		: [];
	const comments = await bringComments(step, id, given);
	if (project && !had?.hidden) changed.push(await linkIssue(step, id, given, project, now));
	const pictures = await comparePictures(step, id, had, given, comments.rows);
	const isChanged = [...changed, comments.changed, pictures.changed].some(Boolean);
	return { is: had ? (isChanged ? 'changed' : 'same') : 'new', lacks: pictures.lacks };
}

/** What a post says, as its row has it. */
function sayingOf({ kind, title, body, steps, viewer, why, team, at }: BroughtPost) {
	return {
		kind,
		title,
		body,
		steps: steps || null,
		viewer: viewer || null,
		why: why || null,
		byTeam: team,
		createdAt: new Date(at)
	};
}

const wordsIn = ({ title, body, steps = '', viewer = '', why = '' }: BroughtPost) =>
	wordsToKeep(title, everything({ body, steps, viewer, why }));

async function addPost(step: Database, given: BroughtPost): Promise<number> {
	const [added] = await step
		.insert(post)
		.values({
			...sayingOf(given),
			...wordsIn(given),
			status: given.status,
			source: given.source,
			sourceNumber: given.number,
			sourceAccount: given.account,
			oldVotes: given.votes
		})
		.returning({ id: post.id });
	if (!added) throw new Error('The database kept no post');
	const reached = stepOf(given);
	if (reached) await step.insert(postStep).values({ ...reached, postId: added.id });
	return added.id;
}

/** Whether a row already is as it should be. */
const isSo = (row: Record<string, unknown>, next: Record<string, unknown>) =>
	Object.entries(next).every(([name, value]) =>
		value instanceof Date
			? value.getTime() === (row[name] as Date | null)?.getTime()
			: value === row[name]
	);

/** Nobody changed it here, and its author did not get it back: it says what the folder says. */
const isAsBrought = ({ editedAt, authorId }: { editedAt: Date | null; authorId: string | null }) =>
	!editedAt && !authorId;

const isMerged = (had: Post | undefined) => had?.hidden === 'merged';

async function followText(step: Database, had: Post, given: BroughtPost): Promise<boolean> {
	// A merge made a comment of its text.
	if (!isAsBrought(had) || isMerged(had)) return false;
	const says = sayingOf(given);
	if (isSo(had, says)) return false;
	await step
		.update(post)
		.set({ ...says, ...wordsIn(given) })
		.where(eq(post.id, had.id));
	return true;
}

/** The one step of a post that is more than new. Nobody of the hub did it. */
function stepOf({ status, said, at }: BroughtPost) {
	return status === 'new'
		? undefined
		: { status, text: said?.text || null, createdAt: new Date(said?.at ?? at) };
}

/** Its status follows as long as nobody of the team moved it here, and GitHub did not either. */
async function followStatus(step: Database, had: Post, given: BroughtPost): Promise<boolean> {
	if (isMerged(had)) return false;
	const moves = await step
		.select()
		.from(postStep)
		.where(and(eq(postStep.postId, had.id), isNotNull(postStep.status)));
	const [was] = moves;
	if (moves.length > 1 || was?.personId || was?.via || was?.byGitHub) return false;
	const reached = stepOf(given);
	if (reached ? was && isSo(was, reached) : !was) return false;
	if (!reached) await step.delete(postStep).where(eq(postStep.id, was?.id ?? 0));
	else if (was) await step.update(postStep).set(reached).where(eq(postStep.id, was.id));
	else await step.insert(postStep).values({ ...reached, postId: had.id });
	await step.update(post).set({ status: given.status }).where(eq(post.id, had.id));
	return true;
}

/**
 * The votes it had there. A post holds those of the ones that were merged into it too: only its own
 * follow, and they follow as well in each post it was merged into.
 */
async function followVotes(step: Database, had: Post, given: BroughtPost): Promise<boolean> {
	const [inside] = await step
		.select({ votes: sql<number>`coalesce(sum(${post.oldVotes}), 0)::int` })
		.from(post)
		.where(eq(post.mergedInto, had.id));
	// Whoever got it back votes for it here: theirs is not counted twice.
	const own = Math.max(0, given.votes - (had.authorId ? 1 : 0));
	const more = own - (had.oldVotes - (inside?.votes ?? 0));
	if (more === 0) return false;
	await step
		.update(post)
		.set({ oldVotes: sql`${post.oldVotes} + ${more}` })
		.where(isOnTheWayOf(had.id));
	return true;
}

/** Its issue on GitHub, as "It's already on GitHub" links it. Nothing when another post has it. */
async function linkIssue(
	step: Database,
	id: number,
	{ source, number }: BroughtPost,
	project: string,
	now: Date
): Promise<boolean> {
	if (source !== 'github' || (await step.$count(issue, isIts(id))) > 0) return false;
	if (await whoHas(step, { project, number })) return false;
	return giveIssue(step, id, undefined, { project, number }, now);
}

type Row = Pick<
	typeof comment.$inferSelect,
	'id' | 'sourceNumber' | 'body' | 'byTeam' | 'createdAt' | 'authorId' | 'editedAt' | 'removedAt'
>;

/** Its comments: those that are new here, and the text of the others. One that was removed stays so. */
async function bringComments(
	step: Database,
	id: number,
	{ source, comments }: BroughtPost
): Promise<{ changed: boolean; rows: Map<number, Row> }> {
	if (comments.length === 0) return { changed: false, rows: new Map() };
	const numbers = comments.map(({ number }) => number);
	// Wherever a merge took them.
	const found: Row[] = await step
		.select()
		.from(comment)
		.where(and(eq(comment.source, source), inArray(comment.sourceNumber, numbers)));
	const rows = new Map(found.map((one) => [one.sourceNumber ?? 0, one]));
	const sayingOf = ({ body, team, at }: BroughtComment) => ({
		body,
		byTeam: team,
		createdAt: new Date(at)
	});

	let changed = false;
	for (const one of comments) {
		const had = rows.get(one.number);
		if (!had || had.removedAt || !isAsBrought(had) || isSo(had, sayingOf(one))) continue;
		await step.update(comment).set(sayingOf(one)).where(eq(comment.id, had.id));
		changed = true;
	}

	const fresh = comments.filter(({ number }) => !rows.has(number));
	if (fresh.length === 0) return { changed, rows };
	// Those of a merged post are where it is now, and go back with it.
	const [now] = await step
		.select({ id: post.id })
		.from(post)
		.where(and(isOnTheWayOf(id), isNull(post.mergedInto)));
	const postId = now?.id ?? id;
	const added = await step
		.insert(comment)
		.values(
			fresh.map((one) => ({
				...sayingOf(one),
				postId,
				cameFrom: postId === id ? null : id,
				source,
				sourceNumber: one.number,
				sourceAccount: one.account
			}))
		)
		.returning();
	for (const one of added) rows.set(one.sourceNumber ?? 0, one);
	return { changed: true, rows };
}

/** The pictures the hub does not have yet. Those that the folder has no more go, with the text. */
async function comparePictures(
	step: Database,
	postId: number,
	had: Post | undefined,
	given: BroughtPost,
	comments: Map<number, Row>
): Promise<{ changed: boolean; lacks: Lacking[] }> {
	const ids = [...comments.values()].map(({ id }) => id);
	const there = await step
		.select({ id: picture.id, commentId: picture.commentId, place: picture.place })
		.from(picture)
		.where(or(eq(picture.postId, postId), inArray(picture.commentId, ids)));
	const lacks: Lacking[] = [];
	const gone: string[] = [];
	const compare = (
		commentId: number | null,
		count: number,
		row: Pick<Row, 'authorId' | 'editedAt'> | undefined,
		of: Omit<Lacking, 'place'>
	) => {
		// Whoever changed the text chose its pictures too.
		if (row?.editedAt) return;
		const its = there.filter((one) => one.commentId === commentId);
		if (row && isAsBrought(row)) {
			gone.push(...its.filter(({ place }) => place >= count).map(({ id }) => id));
		}
		for (let place = 0; place < count; place++) {
			if (!its.some((one) => one.place === place)) lacks.push({ ...of, place });
		}
	};
	// A merge gave its pictures to the comment that says what it said.
	if (!isMerged(had)) compare(null, given.pictures.length, had, {});
	for (const { number, pictures } of given.comments) {
		const row = comments.get(number);
		if (row && !row.removedAt) compare(row.id, pictures.length, row, { comment: number });
	}
	if (gone.length > 0) await step.delete(picture).where(inArray(picture.id, gone));
	return { changed: gone.length > 0, lacks };
}
