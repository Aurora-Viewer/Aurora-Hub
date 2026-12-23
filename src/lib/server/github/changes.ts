import { eq } from 'drizzle-orm';
import { isMerged, IS_IN_REVIEW, type Changes, type Pull, type Version } from '../../releases.ts';
import type { Database } from '../db/index.ts';
import { setting } from '../db/schema.ts';
import { SiteAway } from '../way-out.ts';
import type { Place } from './app.ts';
import { listened, readConnection, type Connection, type Means } from './connection.ts';

// What goes in the next release (docs/SPEC.md, section 7.8): the pull requests that came in since the
// last one, and those that wait for a review. One question, asked when someone opens the Releases
// page and the last answer is a few minutes old. That answer stays in the table of the settings, for
// when GitHub does not answer.

const NAME = 'github-changes';
const MINUTE = 60 * 1000;
/** Between two answers. */
const FRESH = 3 * MINUTE;
/** Before the hub asks again, when GitHub did not answer. */
const AGAIN = MINUTE;
/** The most GitHub gives at once, and the most that is read here: the rest is on its own pages. */
const NEWEST = 100;

type There = Connection & { place: Place };

interface Found {
	issueCount: number;
	nodes: ({
		number?: number;
		title: string;
		url: string;
		createdAt: string;
		mergedAt: string | null;
		author: { login: string } | null;
	} | null)[];
}
interface Released {
	tagName: string;
	url: string;
	publishedAt: string | null;
	isDraft?: boolean;
	isPrerelease?: boolean;
}
interface Answer {
	data?: {
		repository: { latestRelease: Released | null; releases: { nodes: (Released | null)[] } } | null;
		merged: Found;
		review: Found;
	};
	errors?: { message: string }[];
}

const PULLS = `issueCount
	nodes { ... on PullRequest { number title url createdAt mergedAt author { login } } }`;
const QUESTION = `query($owner: String!, $name: String!, $merged: String!, $review: String!) {
	repository(owner: $owner, name: $name) {
		latestRelease { tagName url publishedAt }
		releases(first: 10, orderBy: { field: CREATED_AT, direction: DESC }) {
			nodes { tagName url publishedAt isDraft isPrerelease }
		}
	}
	merged: search(query: $merged, type: ISSUE, first: ${String(NEWEST)}) { ${PULLS} }
	review: search(query: $review, type: ISSUE, first: ${String(NEWEST)}) { ${PULLS} }
}`;

/** "v0.10.0-beta.2" is "0.10.0-beta.2". */
const versionOf = (one: Released | null | undefined): Version | null =>
	one?.publishedAt
		? { name: one.tagName.replace(/^v(?=\d)/i, ''), address: one.url, at: one.publishedAt }
		: null;

function pullsOf({ issueCount, nodes }: Found, isIn: boolean): Changes['merged'] {
	const newest = nodes.flatMap((one): Pull[] => {
		const at = isIn ? one?.mergedAt : one?.createdAt;
		if (!one?.number || !at) return [];
		const { number, title, url, author } = one;
		return [{ number, title, address: url, by: author?.login ?? null, at }];
	});
	return { count: issueCount, newest: newest.sort((a, b) => b.at.localeCompare(a.at)) };
}

/** Asks GitHub. "since" is the last release that the hub knew. */
async function ask(
	{ app, place: { installation, project } }: There,
	since: string | undefined,
	now: Date
): Promise<Changes> {
	const [owner, name] = project.split('/');
	const { data, errors } = (await app.ask(installation, 'POST', '/graphql', {
		query: QUESTION,
		variables: {
			owner,
			name,
			merged: `repo:${project} ${isMerged(since)} sort:updated-desc`,
			review: `repo:${project} ${IS_IN_REVIEW} sort:created-desc`
		}
	})) as Answer;
	if (!data?.repository) throw new SiteAway(`GitHub said: ${errors?.[0]?.message ?? 'nothing'}`);
	const { latestRelease, releases } = data.repository;
	const release = versionOf(latestRelease);
	const beta = versionOf(releases.nodes.find((one) => one?.isPrerelease && !one.isDraft));
	return {
		project,
		at: now.toISOString(),
		release,
		beta: beta && beta.at > (release?.at ?? '') ? beta : null,
		merged: pullsOf(data.merged, true),
		review: pullsOf(data.review, false)
	};
}

async function readKept(db: Database, project: string): Promise<Changes | undefined> {
	const [kept] = await db
		.select({ value: setting.value })
		.from(setting)
		.where(eq(setting.name, NAME));
	const read = kept && (JSON.parse(kept.value) as Changes);
	return read?.project === project ? read : undefined;
}

/** Asks how it is now, and keeps the answer. */
export async function bringChanges(
	db: Database,
	there: There,
	before: Changes | undefined,
	now: Date
): Promise<void> {
	const since = before?.release?.at;
	let changes = await listened(ask(there, since, now));
	// A release came out since, or this is the first question.
	const last = changes.release?.at;
	if (last !== since) changes = await listened(ask(there, last, now));
	const next = { value: JSON.stringify(changes), updatedAt: now };
	await db
		.insert(setting)
		.values({ name: NAME, ...next })
		.onConflictDoUpdate({ target: setting.name, set: next });
}

// One question at a time, whoever looks. There is one hub at a time.
const last: { asked: Promise<void> | undefined; failed: Date | undefined } = {
	asked: undefined,
	failed: undefined
};

function start(db: Database, there: There, before: Changes | undefined, now: Date) {
	last.asked ??= bringChanges(db, there, before, now)
		.then(
			() => {
				last.failed = undefined;
			},
			(reason: unknown) => {
				last.failed = now;
				if (!(reason instanceof SiteAway)) console.error('GitHub:', reason);
			}
		)
		.finally(() => (last.asked = undefined));
	return last.asked;
}

export type Going =
	| { is: 'none' | 'silent' }
	/** GitHub did not answer the last time, when it is old. */
	| { is: 'known'; changes: Changes; old: boolean };

/** What GitHub said last. When that is not new, it is asked again meanwhile: "later" is when it is. */
export async function readChanges(
	db: Database,
	means: Means | undefined,
	now = new Date()
): Promise<{ github: Going; later?: Promise<void> | undefined }> {
	const connection = means && (await readConnection(db, means));
	const place = connection?.place;
	if (!place) return { github: { is: 'none' } };
	const kept = await readKept(db, place.project);
	const isFresh = kept && now.getTime() - Date.parse(kept.at) < FRESH;
	const mayAsk = !last.failed || now.getTime() - last.failed.getTime() >= AGAIN;
	const later = !isFresh && mayAsk ? start(db, { ...connection, place }, kept, now) : undefined;
	if (kept) {
		return { github: { is: 'known', changes: kept, old: !isFresh && !!last.failed }, later };
	}
	// The first time, there is nothing to show meanwhile.
	await later;
	const first = await readKept(db, place.project);
	return { github: first ? { is: 'known', changes: first, old: false } : { is: 'silent' } };
}
