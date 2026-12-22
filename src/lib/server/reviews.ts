import { and, asc, eq, getTableColumns, isNotNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
	inOrder,
	isWaiting,
	LONGEST_REQUEST,
	LONGEST_REVIEW,
	mayAsk,
	pullAddress,
	stepOf,
	type AskAnswer,
	type MyPull,
	type PullNews,
	type Review,
	type ReviewAnswer,
	type ToReview
} from '../pulls.ts';
import { can, type Holder, type Role } from '../roles.ts';
import type { Database } from './db/index.ts';
import { githubAccount, person, pull, reviewRequest } from './db/schema.ts';
import { GitHubRefused } from './github/app.ts';
import { listened, readConnection, readPlace, type Means } from './github/connection.ts';
import { askAs } from './github/pass.ts';
import { SiteAway } from './way-out.ts';

// Pull requests that wait for the team (docs/SPEC.md, 8.3). GitHub says how each one is
// (github/pulls.ts); here is what its author asks, and what the team answers.

const reviewer = alias(person, 'reviewer');
const answerer = alias(person, 'answerer');
const reviewerAccount = alias(githubAccount, 'reviewer_account');

const isAbout = and(eq(reviewRequest.project, pull.project), eq(reviewRequest.number, pull.number));

type Row = Awaited<ReturnType<typeof find>>[number];

/** Pull requests of the project, with what was asked and answered. */
async function find(db: Database, only: { by?: string; number?: number; asked?: boolean }) {
	const place = await readPlace(db);
	if (!place) return [];
	return db
		.select({
			...getTableColumns(pull),
			author: person.username,
			reviewerName: reviewer.username,
			asked: reviewRequest,
			answerer: answerer.username,
			readAt: githubAccount.readAt,
			allReadAt: person.allReadAt
		})
		.from(pull)
		.innerJoin(person, eq(person.id, pull.personId))
		.innerJoin(githubAccount, eq(githubAccount.personId, pull.personId))
		.leftJoin(reviewRequest, isAbout)
		.leftJoin(answerer, eq(answerer.id, reviewRequest.answeredBy))
		.leftJoin(reviewerAccount, eq(reviewerAccount.githubId, pull.reviewerId))
		.leftJoin(reviewer, eq(reviewer.id, reviewerAccount.personId))
		.where(
			and(
				eq(pull.project, place.project),
				only.by === undefined ? undefined : eq(pull.personId, only.by),
				only.number === undefined ? undefined : eq(pull.number, only.number),
				only.asked ? isNotNull(reviewRequest.number) : undefined
			)
		);
}

/** The last thing the team said: on the hub, or on GitHub itself. */
function reviewOf(row: Row): MyPull['review'] {
	const { asked, reviewedAt } = row;
	if (asked?.answer && asked.answeredAt && !(reviewedAt && reviewedAt > asked.answeredAt)) {
		return {
			what: asked.answer,
			by: row.answerer,
			text: asked.answerText,
			at: asked.answeredAt,
			head: asked.answerHead
		};
	}
	if (!row.review || !reviewedAt) return undefined;
	return {
		what: row.review,
		by: row.reviewerName ?? row.reviewer,
		text: row.reviewText,
		at: reviewedAt,
		head: row.reviewHead
	};
}

function read(row: Row): MyPull {
	const { project, number, title, state, draft, queued, conflict, checks } = row;
	const { labels, head, locked, endedAt, asked } = row;
	const pull = {
		...{ number, title, state, draft, queued, conflict, checks },
		...{ labels, head, locked, endedAt },
		asked: asked ? { at: asked.createdAt, message: asked.message } : undefined,
		review: reviewOf(row)
	};
	return { ...pull, address: pullAddress(project, number), step: stepOf(pull) };
}

/** The pull requests of someone, what they have to do something about first. */
export const readMyPulls = async (db: Database, me: string): Promise<MyPull[]> =>
	inOrder((await find(db, { by: me })).map(read));

function readForTeam(row: Row, me: string): ToReview {
	const { author, first, additions, deletions, files, personId } = row;
	return { ...read(row), author, first, additions, deletions, files, mine: personId === me };
}

/** Answered ones that the team still sees, the last first. */
const MOST_ANSWERED = 10;

/** What the team is asked to look at, the oldest first, and what it answered lately. */
export async function readReviews(
	db: Database,
	me: string
): Promise<{ waiting: ToReview[]; answered: ToReview[] }> {
	const all = (await find(db, { asked: true })).map((row) => readForTeam(row, me));
	const askedAt = ({ asked }: ToReview) => asked?.at.getTime() ?? 0;
	const answeredAt = ({ review }: ToReview) => review?.at.getTime() ?? 0;
	return {
		// One that its author has to change first comes back by itself.
		waiting: all
			.filter(({ step }) => step === 'waiting')
			.toSorted((a, b) => askedAt(a) - askedAt(b)),
		answered: all
			.filter((one) => one.review && !isWaiting({ ...one, state: 'open' }))
			.toSorted((a, b) => answeredAt(b) - answeredAt(a))
			.slice(0, MOST_ANSWERED)
	};
}

export const countReviews = async (db: Database): Promise<number> =>
	(await find(db, { asked: true })).filter((row) => read(row).step === 'waiting').length;

/** Its author asks the team to look at it, for the first time or again. */
export async function askReview(
	db: Database,
	me: string,
	number: number,
	message: string,
	now = new Date()
): Promise<AskAnswer> {
	if (message.length > LONGEST_REQUEST) return { why: 'long', number };
	const [row] = await find(db, { by: me, number });
	if (!row || !mayAsk(read(row).step)) return { why: 'changed', number };
	const next = {
		message: message || null,
		answer: null,
		answerText: null,
		answerHead: null,
		answeredBy: null,
		answeredAt: null,
		createdAt: now
	};
	await db
		.insert(reviewRequest)
		.values({ project: row.project, number, ...next })
		.onConflictDoUpdate({ target: [reviewRequest.project, reviewRequest.number], set: next });
	return { did: 'asked', number };
}

export async function cancelReview(db: Database, me: string, number: number): Promise<AskAnswer> {
	const [row] = await find(db, { by: me, number });
	if (!row?.asked || !isWaiting(read(row))) return { why: 'changed', number };
	await db
		.delete(reviewRequest)
		.where(and(eq(reviewRequest.project, row.project), eq(reviewRequest.number, number)));
	return { did: 'cancelled', number };
}

/** Whoever may say yes or no to this one. The founders decide about some files. */
export const mayDecide = (who: { role: Role }, { locked }: Pick<ToReview, 'locked'>): boolean =>
	!locked || who.role === 'founder';

interface Answer {
	number: number;
	what: Review;
	text: string;
	/** The commit that the page showed. */
	head: string;
	/** "I read the changes on GitHub". */
	isRead: boolean;
}

const EVENTS = { approved: 'APPROVE', changes: 'REQUEST_CHANGES', comment: 'COMMENT' } as const;

/** The team answers. It goes on GitHub, in the name of who wrote it. */
export async function answerReview(
	db: Database,
	means: Means | undefined,
	who: Holder & { id: string; role: Role },
	{ number, what, text, head, isRead }: Answer
): Promise<ReviewAnswer> {
	const no = (why: Extract<ReviewAnswer, { why: string }>['why']) => ({ why, number, what });
	if (what === 'approved' ? !isRead : !text) return no(what === 'approved' ? 'unread' : 'empty');
	if (text.length > LONGEST_REVIEW) return no('long');
	const [row] = await find(db, { number, asked: true });
	const found = row && readForTeam(row, who.id);
	if (!row || !found || found.step !== 'waiting' || found.head !== head) return no('changed');
	if (found.mine || !can(who, 'answer-reviews')) return no('changed');
	if (what !== 'comment' && !mayDecide(who, found)) return no('founders');

	const connection = means && (await readConnection(db, means));
	if (!connection) return no('failed');
	const { project, title } = row;
	let said: { submitted_at?: string } | undefined;
	try {
		const asked = listened(
			askAs(db, means, connection, who.id, {
				method: 'POST',
				path: `/repos/${project}/pulls/${String(number)}/reviews`,
				body: { commit_id: head, event: EVENTS[what], ...(text && { body: text }) }
			})
		);
		const answer = await asked;
		if (!answer) return no('unlinked');
		said = answer.said as typeof said;
	} catch (reason) {
		if (reason instanceof GitHubRefused) {
			console.error('A review on GitHub:', reason);
			return no('refused');
		}
		if (reason instanceof SiteAway) return no('failed');
		throw reason;
	}
	await db
		.update(reviewRequest)
		.set({
			answer: what,
			answerText: text || null,
			answerHead: head,
			answeredBy: who.id,
			// The moment GitHub gives it: the hub knows by it that they are one and the same.
			answeredAt: said?.submitted_at ? new Date(said.submitted_at) : new Date()
		})
		.where(and(eq(reviewRequest.project, project), eq(reviewRequest.number, number)));
	return { did: what, number, title };
}

/** What someone hears about their pull requests: one line each, the newest first. */
export async function readPullNews(
	db: Database,
	me: string,
	between?: { after: Date; until: Date }
): Promise<PullNews[]> {
	return (await find(db, { by: me }))
		.flatMap((row): PullNews[] => {
			const { number, title, state, endedAt, readAt, allReadAt } = row;
			const line = { kind: 'pull' as const, id: number, title };
			const isUnread = (at: Date) => !(readAt && at <= readAt) && !(allReadAt && at <= allReadAt);
			const said = reviewOf(row);
			const last =
				state === 'merged' && endedAt
					? { what: 'merged' as const, by: null, at: endedAt }
					: said && { what: said.what, by: said.by, at: said.at };
			return last ? [{ ...line, ...last, unread: isUnread(last.at) }] : [];
		})
		.filter(({ at, unread }) => !between || (unread && at > between.after && at <= between.until))
		.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/** They looked at their pull requests, as they were then. */
export async function markPullsRead(db: Database, me: string, at: Date): Promise<void> {
	const mine = eq(githubAccount.personId, me);
	const [found] = await db.select({ readAt: githubAccount.readAt }).from(githubAccount).where(mine);
	// A page left open since yesterday takes nothing back.
	if (!found || (found.readAt && found.readAt >= at)) return;
	await db.update(githubAccount).set({ readAt: at }).where(mine);
}

/** What the hub has of their pull requests and of the reviews they wrote, for them to keep. */
export async function collectPulls(db: Database, me: string) {
	const [mine, written] = await Promise.all([
		db
			.select({ pull, asked: reviewRequest })
			.from(pull)
			.leftJoin(reviewRequest, isAbout)
			.where(eq(pull.personId, me))
			.orderBy(asc(pull.number)),
		db
			.select()
			.from(reviewRequest)
			.where(eq(reviewRequest.answeredBy, me))
			.orderBy(asc(reviewRequest.answeredAt))
	]);
	return {
		pullRequests: mine.map(({ pull: { project, number, title }, asked }) => ({
			title,
			address: pullAddress(project, number),
			askedForAReviewOn: asked?.createdAt ?? null,
			message: asked?.message ?? null
		})),
		reviews: written.map(({ project, number, answer, answerText, answeredAt }) => ({
			address: pullAddress(project, number),
			answer,
			text: answerText,
			on: answeredAt
		}))
	};
}
