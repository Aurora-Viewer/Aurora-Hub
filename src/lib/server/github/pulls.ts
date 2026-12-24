import { and, eq, lt } from 'drizzle-orm';
import type { Checks } from '../../pulls.ts';
import type { Database } from '../db/index.ts';
import { githubAccount, pull, reviewRequest } from '../db/schema.ts';
import { askAbout, inParts, isSettled, type There } from './ask.ts';
import { isOwned, readOwners, type Rule } from './owners.ts';

// The pull requests of those who linked their account (docs/SPEC.md, 8.3), as they are on GitHub now.
// The hub reads the list of the open ones, and then only those of the people it knows, when something
// is new about them.

const DAY = 24 * 60 * 60 * 1000;
/** One that is over stays in their list this long. */
export const KEPT = 30 * DAY;

/** One page of the list of the open ones. */
const LISTED = 100;
/** Pull requests in one question: each one has its checks and its reviews. */
const AT_ONCE = 20;

interface Someone {
	login: string;
	/** Only for people: an app has none. */
	databaseId?: number | null;
}

/** One of the open ones, as the list says it. */
interface Open {
	number: number;
	author: Someone;
	updatedAt: string;
	isInMergeQueue: boolean;
	mergeable: Seen['mergeable'];
}

interface Listed {
	pullRequests: {
		nodes: ((Omit<Open, 'author'> & { author: Someone | null }) | null)[];
		pageInfo: { hasNextPage: boolean; endCursor: string | null };
	};
}

/** The open pull requests, and who wrote each one. */
async function listOpen(there: There): Promise<Open[]> {
	const open: Open[] = [];
	let after: string | null = null;
	do {
		const { pullRequests }: Listed = await askAbout<Listed>(
			there,
			`pullRequests(states: OPEN, first: ${String(LISTED)}, after: $after) {
				nodes {
					number updatedAt isInMergeQueue mergeable
					author { login ... on User { databaseId } }
				}
				pageInfo { hasNextPage endCursor }
			}`,
			{ after },
			', $after: String'
		);
		for (const one of pullRequests.nodes) {
			if (one?.author) open.push({ ...one, author: one.author });
		}
		after = pullRequests.pageInfo.hasNextPage ? pullRequests.pageInfo.endCursor : null;
	} while (after);
	return open;
}

type Context =
	| { __typename: 'CheckRun'; status: string; conclusion: string | null; isRequired: boolean }
	| { __typename: 'StatusContext'; state: string; isRequired: boolean };

/** What GitHub says of one pull request. */
export interface Seen {
	number: number;
	title: string;
	state: 'OPEN' | 'CLOSED' | 'MERGED';
	isDraft: boolean;
	isInMergeQueue: boolean;
	mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
	headRefOid: string;
	authorAssociation: string;
	additions: number;
	deletions: number;
	changedFiles: number;
	mergedAt: string | null;
	closedAt: string | null;
	author: Someone | null;
	labels: { nodes: ({ name: string } | null)[] };
	commits: {
		nodes: ({
			commit: { statusCheckRollup: { contexts: { nodes: (Context | null)[] } } | null };
		} | null)[];
	};
	latestOpinionatedReviews: {
		nodes: ({
			state: string;
			body: string;
			submittedAt: string | null;
			commit: { oid: string } | null;
			author: Someone | null;
		} | null)[];
	};
}

const what = (number: number) => `number title state isDraft isInMergeQueue mergeable headRefOid
	authorAssociation additions deletions changedFiles mergedAt closedAt
	author { login ... on User { databaseId } }
	labels(first: 50) { nodes { name } }
	commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
		__typename
		... on CheckRun { status conclusion isRequired(pullRequestNumber: ${String(number)}) }
		... on StatusContext { state isRequired(pullRequestNumber: ${String(number)}) }
	} } } } } }
	latestOpinionatedReviews(first: 20, writersOnly: true) {
		nodes { state body submittedAt commit { oid } author { login ... on User { databaseId } } }
	}`;

async function look(there: There, numbers: number[]): Promise<Seen[]> {
	const found: Seen[] = [];
	for (const some of inParts(numbers, AT_ONCE)) {
		const each = some.map(
			(one) => `p${String(one)}: pullRequest(number: ${String(one)}) { ${what(one)} }`
		);
		const seen = await askAbout<Record<string, Seen | null>>(there, each.join('\n'));
		found.push(...Object.values(seen).filter((one) => one !== null));
	}
	return found;
}

const PASSES = ['SUCCESS', 'NEUTRAL', 'SKIPPED'];
/** Somebody of the team has to let them start. */
const WAITS = ['ACTION_REQUIRED', 'EXPECTED', 'PENDING'];

/** How its checks went. Where the project says which ones are needed, the others do not count. */
export function checksOf({ commits }: Pick<Seen, 'commits'>): Checks {
	const all = (commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? []).filter(
		(one) => one !== null
	);
	const needed = all.filter(({ isRequired }) => isRequired);
	const each = (needed.length > 0 ? needed : all).map((one) => {
		const said = one.__typename === 'CheckRun' ? one.conclusion : one.state;
		if (!said || WAITS.includes(said)) return 'running';
		return PASSES.includes(said) ? 'passed' : 'failed';
	});
	if (each.length === 0) return 'none';
	return (['failed', 'running'] as const).find((one) => each.includes(one)) ?? 'passed';
}

const SAYS: Record<string, 'approved' | 'changes'> = {
	APPROVED: 'approved',
	CHANGES_REQUESTED: 'changes'
};

/** The last review that says yes or no. */
function reviewOf({ latestOpinionatedReviews: { nodes } }: Seen) {
	const last = nodes
		.flatMap((one) => {
			const review = one && SAYS[one.state];
			return review && one.submittedAt ? [{ ...one, review, at: new Date(one.submittedAt) }] : [];
		})
		.sort((a, b) => a.at.getTime() - b.at.getTime())
		.at(-1);
	return {
		review: last?.review ?? null,
		reviewerId: last?.author?.databaseId ?? null,
		reviewer: last?.author?.login ?? null,
		reviewText: last?.body.trim() || null,
		reviewHead: last?.commit?.oid ?? null,
		reviewedAt: last?.at ?? null
	};
}

/** The reviews that do not count any more, most often because of a new commit. */
const dismissed = ({ latestOpinionatedReviews: { nodes } }: Seen): Date[] =>
	nodes.flatMap((one) =>
		one?.state === 'DISMISSED' && one.submittedAt ? [new Date(one.submittedAt)] : []
	);

/** The places GitHub reads the owners of the files from, the first one that is there. */
const OWNERS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'];

interface Owners {
	/** Which version of the file it is. */
	oid: string;
	rules: Rule[];
}

async function askOwners(there: There): Promise<Owners> {
	const each = OWNERS.map(
		(path, index) =>
			`o${String(index)}: object(expression: "HEAD:${path}") { ... on Blob { oid text } }`
	);
	const files = await askAbout<Record<string, { oid?: string; text?: string | null } | null>>(
		there,
		each.join('\n')
	);
	const [found] = OWNERS.flatMap((_, index) => files[`o${String(index)}`] ?? []);
	return { oid: found?.oid ?? 'none', rules: readOwners(found?.text ?? '') };
}

/** The most files GitHub tells of one pull request, and how many at a time. */
const MOST_FILES = 3000;
const FILES = 100;

/** It changes a file that has an owner. */
async function isLocked({ app, place }: There, number: number, { rules }: Owners) {
	if (rules.length === 0) return false;
	const path = `/repos/${place.project}/pulls/${String(number)}/files?per_page=${String(FILES)}`;
	for (let page = 1; page <= MOST_FILES / FILES; page += 1) {
		const files = (await app.ask(place.installation, 'GET', `${path}&page=${String(page)}`)) as {
			filename: string;
			previous_filename?: string;
		}[];
		const paths = files.flatMap(({ filename, previous_filename: before }) =>
			before ? [filename, before] : [filename]
		);
		if (isOwned(rules, paths)) return true;
		if (files.length < FILES) return false;
	}
	// GitHub does not tell them all: a founder looks.
	return true;
}

/** Writes how one pull request is now. */
async function keep(
	db: Database,
	there: There,
	personId: string,
	seen: Seen,
	owners: Owners
): Promise<void> {
	const { number } = seen;
	const key = { project: there.place.project, number };
	const same = and(eq(pull.project, key.project), eq(pull.number, number));
	const [had] = await db.select().from(pull).where(same);
	const lockedFor = `${seen.headRefOid} ${owners.oid}`;
	const state = ({ OPEN: 'open', MERGED: 'merged', CLOSED: 'closed' } as const)[seen.state];
	const known = had?.lockedFor === lockedFor || state !== 'open';
	const endedAt = seen.mergedAt ?? seen.closedAt;
	const now = {
		title: seen.title,
		state,
		draft: seen.isDraft,
		queued: seen.isInMergeQueue,
		// GitHub does not always know, right after something came in.
		conflict: seen.mergeable === 'UNKNOWN' ? !!had?.conflict : seen.mergeable === 'CONFLICTING',
		checks: checksOf(seen),
		labels: seen.labels.nodes.flatMap((one) => one?.name ?? []).sort(),
		head: seen.headRefOid,
		additions: seen.additions,
		deletions: seen.deletions,
		files: seen.changedFiles,
		first: ['FIRST_TIME_CONTRIBUTOR', 'FIRST_TIMER'].includes(seen.authorAssociation),
		locked: known ? !!had?.locked : await isLocked(there, number, owners),
		lockedFor,
		...reviewOf(seen),
		endedAt: endedAt ? new Date(endedAt) : null
	};
	await db.transaction(async (step) => {
		await step
			.insert(pull)
			.values({ ...key, personId, ...now })
			.onConflictDoUpdate({ target: [pull.project, pull.number], set: { personId, ...now } });
		// An answer that GitHub does not count any more is taken back here too: it waits again.
		for (const at of dismissed(seen)) {
			await step
				.update(reviewRequest)
				.set({
					answer: null,
					answerText: null,
					answerHead: null,
					answeredBy: null,
					answeredAt: null
				})
				.where(
					and(
						eq(reviewRequest.project, key.project),
						eq(reviewRequest.number, number),
						eq(reviewRequest.answeredAt, at)
					)
				);
		}
	});
}

/** When each one had moved, the last time that the hub asked about it. Forgotten when the hub stops. */
const askedAbout = new Map<number, string>();

/**
 * The hub knows how it is. GitHub does not say that it moved when its checks end, when it goes in the
 * merge queue, nor when another one brings a conflict.
 */
const isKnown = (one: Open, had: typeof pull.$inferSelect | undefined): boolean =>
	had?.checks === 'passed' &&
	had.queued === one.isInMergeQueue &&
	(one.mergeable === 'UNKNOWN' || had.conflict === (one.mergeable === 'CONFLICTING')) &&
	askedAbout.get(one.number) === one.updatedAt;

/**
 * Looks at the pull requests of everyone who linked their account: all of them, or only those that have
 * something new.
 */
export async function followPulls(
	db: Database,
	there: There,
	now: Date,
	whole: boolean
): Promise<void> {
	const { project } = there.place;
	const people = await db
		.select({
			id: githubAccount.personId,
			githubId: githubAccount.githubId,
			login: githubAccount.login
		})
		.from(githubAccount);
	if (people.length === 0) return;
	const linked = new Map(people.map((one) => [one.githubId, one]));
	const who = (author: Someone | null) => linked.get(author?.databaseId ?? 0);

	const open = await listOpen(there);
	const theirs = open.filter(({ author }) => who(author));
	for (const { author } of theirs) {
		const one = who(author);
		if (!one || one.login === author.login) continue;
		one.login = author.login;
		await db
			.update(githubAccount)
			.set({ login: author.login })
			.where(eq(githubAccount.personId, one.id));
	}
	const before = await db
		.select()
		.from(pull)
		.where(and(eq(pull.project, project), eq(pull.state, 'open')));
	const had = new Map(before.map((one) => [one.number, one]));
	const listed = new Map(theirs.map((one) => [one.number, one]));
	const news = theirs.filter((one) => whole || !isKnown(one, had.get(one.number)));
	// Those that were open the last time, and are over now.
	const over = before.filter(({ number }) => !listed.has(number));
	const numbers = [...news, ...over].map(({ number }) => number);
	if (numbers.length > 0) {
		const owners = await askOwners(there);
		for (const seen of await look(there, numbers)) {
			const one = who(seen.author);
			if (!one) continue;
			await keep(db, there, one.id, seen, owners);
			const at = listed.get(seen.number)?.updatedAt;
			if (at && isSettled(at, now)) askedAbout.set(seen.number, at);
		}
	}
	// What the hub just heard can be an old story.
	await eraseOldPulls(db, now);
}

/** Those that are over for a month, whether GitHub answers or not. */
export async function eraseOldPulls(db: Database, now: Date): Promise<void> {
	await db.delete(pull).where(lt(pull.endedAt, new Date(now.getTime() - KEPT)));
}
