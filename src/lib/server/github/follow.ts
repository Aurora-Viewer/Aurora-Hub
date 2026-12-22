import { and, asc, desc, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import type { Status } from '../../board.ts';
import { isOver, readVersion, type Mark } from '../../progress.ts';
import type { Database } from '../db/index.ts';
import { issue, post, postStep, type STAGES } from '../db/schema.ts';
import { bringHolder } from '../giving.ts';
import { bringLabels } from '../labels.ts';
import { addStep } from '../steps.ts';
import { SiteAway } from '../way-out.ts';
import { GitHubRefused, type Place } from './app.ts';
import { listened, readConnection, type Connection, type Means } from './connection.ts';
import { inTurn } from './issues.ts';

// How the work goes on GitHub, brought back to the posts (docs/SPEC.md, 5.5). The hub asks how each
// issue is now, and moves the post only when that changed since it last looked: what the team did by
// hand meanwhile stays.

type Stage = (typeof STAGES)[number];
type There = Connection & { place: Place };

/** What GitHub says of one issue. */
interface Seen {
	state: 'OPEN' | 'CLOSED';
	stateReason: string | null;
	assignees: { totalCount: number; nodes: ({ databaseId: number | null } | null)[] };
	labels: { nodes: ({ name: string } | null)[] };
	/** The changes that close it. */
	closedByPullRequestsReferences: {
		nodes: ({
			state: 'OPEN' | 'CLOSED' | 'MERGED';
			reviewDecision: string | null;
			mergedAt: string | null;
			mergeCommit: { oid: string } | null;
		} | null)[];
	};
}

const WHAT = `state stateReason assignees(first: 10) { totalCount nodes { databaseId } }
	labels(first: 100) { nodes { name } }
	closedByPullRequestsReferences(first: 20, includeClosedPrs: true) {
		nodes { state reviewDecision mergedAt mergeCommit { oid } }
	}`;
/** Issues in one question. */
const AT_ONCE = 50;

/** How the issues are now, by number. One that is gone is left out. */
async function look({ app, place }: There, numbers: number[]): Promise<Map<number, Seen>> {
	const [owner = '', name = ''] = place.project.split('/');
	const found = new Map<number, Seen>();
	for (let from = 0; from < numbers.length; from += AT_ONCE) {
		const some = numbers.slice(from, from + AT_ONCE);
		const each = some.map((one) => `i${String(one)}: issue(number: ${String(one)}) { ${WHAT} }`);
		const query = `query($owner: String!, $name: String!) {
			repository(owner: $owner, name: $name) { ${each.join('\n')} }
		}`;
		const { data, errors } = (await app.ask(place.installation, 'POST', '/graphql', {
			query,
			variables: { owner, name }
		})) as { data?: { repository?: Record<string, Seen | null> }; errors?: { message: string }[] };
		// When it asks too much, it says so with a good answer.
		if (!data?.repository) throw new SiteAway(`GitHub said: ${errors?.[0]?.message ?? 'nothing'}`);
		for (const one of some) {
			const seen = data.repository[`i${String(one)}`];
			if (seen) found.set(one, seen);
		}
	}
	return found;
}

/** How far the work is. */
export function stageOf({
	state,
	stateReason,
	assignees,
	closedByPullRequestsReferences: { nodes }
}: Seen): Stage {
	if (state === 'CLOSED') {
		return stateReason === 'NOT_PLANNED' || stateReason === 'DUPLICATE' ? 'dropped' : 'done';
	}
	const changes = nodes.filter((one) => one?.state === 'OPEN');
	if (changes.some((one) => one?.reviewDecision === 'APPROVED')) return 'approved';
	return changes.length > 0 || assignees.totalCount > 0 ? 'working' : 'waiting';
}

/** The change that closed it: the last one that came in. */
function doneBy({ closedByPullRequestsReferences: { nodes } }: Seen) {
	const came = nodes.flatMap((one) =>
		one?.mergeCommit && one.mergedAt ? [{ commit: one.mergeCommit.oid, at: one.mergedAt }] : []
	);
	return came.toSorted((a, b) => a.at.localeCompare(b.at)).at(-1);
}

/** The words of the page are its own: these are for a reader that does not know the marks. */
const SAID: Record<Mark, string> = {
	approved: 'It is checked and approved.',
	beta: 'Testers can try it now in the beta.'
};

async function newestStep(step: Database, postId: number) {
	const [newest] = await step
		.select({ id: postStep.id, mark: postStep.mark })
		.from(postStep)
		.where(eq(postStep.postId, postId))
		.orderBy(desc(postStep.id))
		.limit(1);
	return newest;
}

const mark = (step: Database, postId: number, what: Mark, now: Date) =>
	step
		.insert(postStep)
		.values({ postId, mark: what, text: SAID[what], byGitHub: true, createdAt: now });

/** Holds a post and its issue. Nothing when the hub has something to say first. */
async function hold(step: Database, postId: number, project: string, number: number) {
	const [found] = await step
		.select({ status: post.status, hidden: post.hidden })
		.from(post)
		.where(eq(post.id, postId))
		.for('update');
	const [had] = await step.select().from(issue).where(eq(issue.postId, postId)).for('update');
	const same = had?.project === project && had.number === number && had.wanted === null;
	return found && found.hidden === null && same ? { ...had, status: found.status } : undefined;
}

/** Moves the post when the work moved. */
async function goAlong(
	db: Database,
	postId: number,
	project: string,
	number: number,
	seen: Seen,
	now: Date
): Promise<void> {
	await db.transaction(async (step) => {
		const had = await hold(step, postId, project, number);
		if (!had) return;
		const stage = stageOf(seen);
		const by = stage === 'done' ? doneBy(seen) : undefined;
		const unexplained = stage === 'dropped' && (had.unexplained || had.stage !== 'dropped');
		const labels = seen.labels.nodes.flatMap((one) => one?.name ?? []);
		const assigned = seen.assignees.nodes.flatMap((one) => one?.databaseId ?? []);
		await step
			.update(issue)
			.set({
				stage,
				labels: await bringLabels(step, postId, had.labels, labels),
				assignee: await bringHolder(step, postId, had.assignee, assigned, now),
				open: seen.state === 'OPEN',
				unexplained,
				...(by?.commit !== (had.commit ?? undefined) && {
					commit: by?.commit ?? null,
					comparedAt: by ? new Date(by.at) : null
				})
			})
			.where(eq(issue.postId, postId));

		const { status } = had;
		const before = had.stage ?? 'waiting';
		if (stage === before || status === 'declined' || status === 'released') return;
		const go = (to: Status) =>
			addStep(step, postId, { status: to, byGitHub: true, createdAt: now });
		if (stage === 'done') {
			if (!isOver(status)) await go('fixed');
			return;
		}
		if (stage === 'dropped') return;
		// It was done, and it is opened again.
		const again = before === 'done' && status === 'fixed';
		if (stage === 'waiting') {
			if (again) await go('planned');
			return;
		}
		if (again || (status !== 'working' && !isOver(status))) await go('working');
		const newest = await newestStep(step, postId);
		if (stage === 'approved') {
			if (!isOver(status) || again) await mark(step, postId, 'approved', now);
		} else if (newest?.mark === 'approved') {
			// It changed since: someone has to check it again.
			await step.delete(postStep).where(eq(postStep.id, newest.id));
		}
	});
}

interface Release {
	tag_name: string;
	draft: boolean;
	prerelease: boolean;
	published_at: string | null;
}

/** Questions about releases in one round: the next round asks the rest. */
const MOST_COMPARED = 100;

/** Which beta, and which release, have what was done. */
async function lookAtReleases(db: Database, { app, place }: There, now: Date): Promise<void> {
	const { project, installation } = place;
	const waiting = await db
		.select({
			postId: issue.postId,
			number: issue.number,
			commit: issue.commit,
			comparedAt: issue.comparedAt
		})
		.from(issue)
		.innerJoin(post, eq(post.id, issue.postId))
		.where(
			and(
				eq(issue.project, project),
				isNotNull(issue.commit),
				eq(post.status, 'fixed'),
				isNull(post.hidden)
			)
		)
		.orderBy(asc(issue.comparedAt));
	if (waiting.length === 0) return;
	const listed = (await app.ask(
		installation,
		'GET',
		`/repos/${project}/releases?per_page=50`
	)) as Release[];
	const releases = listed
		.flatMap(({ tag_name: tag, draft, prerelease, published_at: published }) =>
			draft || !published ? [] : [{ tag, prerelease, at: new Date(published) }]
		)
		.sort((a, b) => a.at.getTime() - b.at.getTime());

	let left = MOST_COMPARED;
	/** Does this release have that change? The second page has no list of files, which can be long. */
	const has = async (tag: string, commit: string): Promise<boolean> => {
		const path = `/repos/${project}/compare/${commit}...${encodeURIComponent(tag)}?per_page=1&page=2`;
		try {
			const { status } = (await app.ask(installation, 'GET', path)) as { status: string };
			return status === 'ahead' || status === 'identical';
		} catch (reason) {
			if (reason instanceof GitHubRefused) return false;
			throw reason;
		}
	};
	for (const { postId, number, commit, comparedAt } of waiting) {
		if (number === null || !commit) continue;
		for (const { tag, prerelease, at } of releases) {
			if (comparedAt && at <= comparedAt) continue;
			if (left-- <= 0) return;
			const isIn = await has(tag, commit);
			const released = await db.transaction(async (step) => {
				const had = await hold(step, postId, project, number);
				if (had?.status !== 'fixed' || had.commit !== commit) return true;
				await step.update(issue).set({ comparedAt: at }).where(eq(issue.postId, postId));
				const version = prerelease ? undefined : readVersion(tag);
				if (!isIn) return false;
				if (version) {
					const made = { status: 'released', releasedIn: version } as const;
					await addStep(step, postId, { ...made, byGitHub: true, createdAt: now });
					return true;
				}
				const newest = await newestStep(step, postId);
				if (prerelease && newest?.mark !== 'beta') await mark(step, postId, 'beta', now);
				return false;
			});
			if (released) break;
		}
	}
}

/** Looks at every issue the team is not done with, and moves the posts along. */
export function followGitHub(
	db: Database,
	means: Means | undefined,
	now = () => new Date()
): Promise<void> {
	return inTurn(async () => {
		const connection = means && (await readConnection(db, means));
		if (!connection?.place) return;
		const { project } = connection.place;
		const there = { ...connection, place: connection.place };
		const followed = await db
			.select({ postId: issue.postId, number: issue.number })
			.from(issue)
			.innerJoin(post, eq(post.id, issue.postId))
			.where(
				and(
					eq(issue.project, project),
					isNotNull(issue.number),
					isNull(issue.wanted),
					ne(post.status, 'released'),
					isNull(post.hidden)
				)
			)
			.orderBy(desc(issue.createdAt));
		if (followed.length === 0) return;
		const numbers = followed.flatMap(({ number }) => number ?? []);
		const seen = await listened(look(there, numbers));
		for (const { postId, number } of followed) {
			const one = number !== null && seen.get(number);
			if (one) await goAlong(db, postId, project, number, one, now());
		}
		await listened(lookAtReleases(db, there, now()));
	});
}
