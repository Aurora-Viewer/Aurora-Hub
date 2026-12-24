import { isDeepStrictEqual } from 'node:util';
import {
	and,
	asc,
	desc,
	eq,
	gte,
	inArray,
	isNotNull,
	isNull,
	ne,
	notInArray,
	or
} from 'drizzle-orm';
import type { Status } from '../../board.ts';
import type { Subject } from '../../github.ts';
import { isOver, readVersion, type Mark } from '../../progress.ts';
import { isTaskOver, type Column } from '../../tasks.ts';
import type { Database } from '../db/index.ts';
import {
	epic,
	githubAccount,
	issue,
	label,
	post,
	postStep,
	task,
	taskStep,
	type STAGES
} from '../db/schema.ts';
import { bringHolder, bringOwner } from '../giving.ts';
import { bringLabels, knownAmong } from '../labels.ts';
import { addStep } from '../steps.ts';
import { addTaskStep } from '../task-steps.ts';
import { readHolder } from '../work.ts';
import { GitHubRefused } from './app.ts';
import { askAbout, inParts, isSettled, type There } from './ask.ts';
import { listened, readConnection, type Means } from './connection.ts';
import { isIts, subjectOf, type Kept } from './issues.ts';
import { followPulls } from './pulls.ts';
import { inTurn } from './tell.ts';

// How the work goes on GitHub, brought back to the posts, the tasks and the epics (docs/SPEC.md, 5.5 and
// 8.2). The hub asks how each issue is now, and moves what it is about only when that changed since it
// last looked: what the team did by hand meanwhile stays. GitHub counts what it is asked, and calls all
// day long: most looks are only at what moved.

type Stage = (typeof STAGES)[number];

/** What GitHub says of one issue. */
interface Seen {
	updatedAt: string;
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

const WHAT = `updatedAt state stateReason assignees(first: 10) { totalCount nodes { databaseId } }
	labels(first: 100) { nodes { name } }
	closedByPullRequestsReferences(first: 20, includeClosedPrs: true) {
		nodes { state reviewDecision mergedAt mergeCommit { oid } }
	}`;
/** Issues in one question. */
const AT_ONCE = 50;

/** How the issues are now, by number. One that is gone is left out. */
async function look(there: There, numbers: number[]): Promise<Map<number, Seen>> {
	const found = new Map<number, Seen>();
	for (const some of inParts(numbers, AT_ONCE)) {
		const each = some.map((one) => `i${String(one)}: issue(number: ${String(one)}) { ${WHAT} }`);
		const seen = await askAbout<Record<string, Seen | null>>(there, each.join('\n'));
		for (const one of some) {
			const issue = seen[`i${String(one)}`];
			if (issue) found.set(one, issue);
		}
	}
	return found;
}

interface Lately {
	issues: { nodes: ({ number: number; updatedAt: string } | null)[] };
	pullRequests: {
		nodes: ({
			updatedAt: string;
			closingIssuesReferences: { nodes: ({ number: number } | null)[] };
		} | null)[];
	};
}

const NEWEST = 'orderBy: { field: UPDATED_AT, direction: DESC }';
const LATELY = `issues(first: 100, ${NEWEST}) { nodes { number updatedAt } }
	pullRequests(first: 50, ${NEWEST}) {
		nodes { updatedAt closingIssuesReferences(first: 20) { nodes { number } } }
	}`;

/**
 * The issues that moved lately, by number, and when. An issue does not move there when the change that
 * closes it does, with an approval for example: here it does.
 */
async function lookLately(there: There): Promise<Map<number, string>> {
	const { issues, pullRequests } = await askAbout<Lately>(there, LATELY);
	const moved = new Map<number, string>();
	const add = (one: { number: number } | null, at: string) => {
		if (one && at > (moved.get(one.number) ?? '')) moved.set(one.number, at);
	};
	for (const one of issues.nodes) if (one) add(one, one.updatedAt);
	for (const change of pullRequests.nodes) {
		if (!change) continue;
		for (const one of change.closingIssuesReferences.nodes) add(one, change.updatedAt);
	}
	return moved;
}

/** How far the work is. Being given a post starts it; a task starts when its holder says so. */
export function stageOf(
	{ state, stateReason, assignees, closedByPullRequestsReferences: { nodes } }: Seen,
	startsOnceGiven = true
): Stage {
	if (state === 'CLOSED') {
		return stateReason === 'NOT_PLANNED' || stateReason === 'DUPLICATE' ? 'dropped' : 'done';
	}
	const changes = nodes.filter((one) => one?.state === 'OPEN');
	if (changes.some((one) => one?.reviewDecision === 'APPROVED')) return 'approved';
	const isGiven = startsOnceGiven && assignees.totalCount > 0;
	return changes.length > 0 || isGiven ? 'working' : 'waiting';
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

/** What an issue is about, held with it. */
type Held = Kept & ({ status: Status } | { column: Column } | { owned: true });

/** Holds something, then its issue. Nothing when the hub has something to say first. */
async function hold(
	step: Database,
	subject: Subject,
	project: string,
	number: number
): Promise<Held | undefined> {
	const about = await lockIt(step, subject);
	const [had] = await step.select().from(issue).where(isIts(subject)).for('update');
	const same = had?.project === project && had.number === number && had.wanted === null;
	return about && same ? { ...had, ...about } : undefined;
}

async function lockIt(step: Database, subject: Subject) {
	if (typeof subject === 'number') {
		const [found] = await step
			.select({ status: post.status })
			.from(post)
			.where(and(eq(post.id, subject), isNull(post.hidden)))
			.for('update');
		return found;
	}
	if ('task' in subject) {
		const [found] = await step
			.select({ column: task.column })
			.from(task)
			.where(and(eq(task.id, subject.task), isNull(task.removedAt)))
			.for('update');
		return found;
	}
	const [found] = await step
		.select({ id: epic.id })
		.from(epic)
		.where(eq(epic.id, subject.epic))
		.for('update');
	return found && { owned: true as const };
}

/** What an issue becomes here, besides its labels and who has it. */
function becomes(had: Kept, seen: Seen) {
	const isPost = had.postId !== null;
	const stage = stageOf(seen, isPost);
	const by = isPost && stage === 'done' ? doneBy(seen) : undefined;
	return {
		stage,
		open: seen.state === 'OPEN',
		// Someone opened it again there.
		undone: had.undone && seen.state !== 'OPEN',
		unexplained: isPost && stage === 'dropped' && (had.unexplained || had.stage !== 'dropped'),
		...(by?.commit !== (had.commit ?? undefined) && {
			commit: by?.commit ?? null,
			comparedAt: by ? new Date(by.at) : null
		})
	};
}

const labelsOn = ({ labels }: Seen) => labels.nodes.flatMap((one) => one?.name ?? []);
const accountsOn = ({ assignees }: Seen) => assignees.nodes.flatMap((one) => one?.databaseId ?? []);

/** What the hub knows of GitHub: its labels, and the accounts that are linked. */
interface Known {
	labels: string[];
	accounts: Set<number>;
}

async function readKnown(db: Database): Promise<Known> {
	const labels = await db.select({ name: label.name }).from(label);
	const accounts = await db.select({ id: githubAccount.githubId }).from(githubAccount);
	return {
		labels: labels.map(({ name }) => name),
		accounts: new Set(accounts.map(({ id }) => id))
	};
}

/** GitHub says what the hub has already, as it does of most of them: nothing to lock nor to write. */
function isAsItWas(had: Kept, seen: Seen, { labels, accounts }: Known): boolean {
	const there = accountsOn(seen);
	const isTheirs =
		had.assignee === null ? !there.some((one) => accounts.has(one)) : there.includes(had.assignee);
	const now = { ...had, ...becomes(had, seen), labels: knownAmong(labels, labelsOn(seen)) };
	return isTheirs && isDeepStrictEqual(now, had);
}

/** Moves what an issue is about when the work moved. False when the hub has something to say first. */
async function goAlong(
	db: Database,
	subject: Subject,
	project: string,
	number: number,
	seen: Seen,
	now: Date
): Promise<boolean> {
	return db.transaction(async (step) => {
		const had = await hold(step, subject, project, number);
		if (!had) return false;
		const isPost = typeof subject === 'number';
		const next = becomes(had, seen);
		const onIssue = {
			before: had.assignee,
			there: accountsOn(seen),
			since: had.createdAt,
			moved: new Date(seen.updatedAt)
		};
		await step
			.update(issue)
			.set({
				...next,
				labels: await bringLabels(step, subject, had.labels, labelsOn(seen)),
				assignee:
					isPost || 'task' in subject
						? await bringHolder(step, subject, onIssue, now)
						: await bringOwner(step, subject.epic, onIssue, now)
			})
			.where(eq(issue.id, had.id));

		const moved = { before: had.stage ?? 'waiting', stage: next.stage };
		if (moved.before === moved.stage) return true;
		// What becomes of an epic is for the team to say, whatever happens to its issue.
		if (isPost && 'status' in had) await movePost(step, subject, had.status, moved, now);
		else if (!isPost && 'task' in subject && 'column' in had) {
			await moveTask(step, subject.task, had.column, moved, now);
		}
		return true;
	});
}

/** How far the work was, and how far it is. */
interface Moved {
	before: Stage;
	stage: Stage;
}

async function movePost(
	step: Database,
	postId: number,
	status: Status,
	{ before, stage }: Moved,
	now: Date
): Promise<void> {
	if (status === 'declined' || status === 'released') return;
	const go = (to: Status) => addStep(step, postId, { status: to, byGitHub: true, createdAt: now });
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
}

/** A change that came in still has to be looked at on the grid: a person says that the task is done. */
async function moveTask(
	step: Database,
	taskId: number,
	column: Column,
	{ before, stage }: Moved,
	now: Date
): Promise<void> {
	const go = (to: Column) =>
		to === column ? undefined : addTaskStep(step, 'GitHub', taskId, to, now);
	const over = isTaskOver(column);
	if (stage === 'done') {
		if (!over) await go('check');
		return;
	}
	if (stage === 'dropped') {
		if (!over) await go('cancelled');
		return;
	}
	// It was closed, and it is opened again.
	const again = (before === 'done' || before === 'dropped') && (over || column === 'check');
	if (stage === 'waiting') {
		if (again) await go((await readHolder(step, { task: taskId })) ? 'doing' : 'todo');
		return;
	}
	if (again || column === 'backlog' || column === 'todo') await go('doing');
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
			postId: post.id,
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
				const isFixed = had && 'status' in had && had.status === 'fixed';
				if (!isFixed || had.commit !== commit) return true;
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

/** Once a task or an epic is over for that long, the hub does not look at its issue any more. */
const LOOKED_AT = 30 * 24 * 60 * 60 * 1000;

/** The team is not done with it. */
function isFollowed(db: Database, now: Date) {
	const since = new Date(now.getTime() - LOOKED_AT);
	const justMoved = db
		.select({ id: taskStep.taskId })
		.from(taskStep)
		.where(gte(taskStep.createdAt, since));
	return or(
		and(ne(post.status, 'released'), isNull(post.hidden)),
		and(
			isNull(task.removedAt),
			or(notInArray(task.column, ['done', 'cancelled']), inArray(task.id, justMoved))
		),
		and(isNotNull(epic.id), or(isNull(epic.closedAt), gte(epic.closedAt, since)))
	);
}

/** When each issue had moved, the last time that the hub went along. Forgotten when the hub stops. */
const wentAlong = new Map<number, string>();

/** It moved since, or the hub never looked at it, as after the hub opened it again. */
function isNew({ id, stage, number }: Kept, moved: Map<number, string>): boolean {
	const at = number === null ? undefined : moved.get(number);
	return stage === null || (at !== undefined && at > (wentAlong.get(id) ?? ''));
}

function follow(
	db: Database,
	means: Means | undefined,
	whole: boolean,
	now = () => new Date()
): Promise<void> {
	return inTurn(async () => {
		const connection = means && (await readConnection(db, means));
		if (!connection?.place) return;
		const { project } = connection.place;
		const there = { ...connection, place: connection.place };
		const followed = await db
			.select({ one: issue })
			.from(issue)
			.leftJoin(post, eq(post.id, issue.postId))
			.leftJoin(task, eq(task.id, issue.taskId))
			.leftJoin(epic, eq(epic.id, issue.epicId))
			.where(
				and(
					eq(issue.project, project),
					isNotNull(issue.number),
					isNull(issue.wanted),
					isFollowed(db, now())
				)
			)
			.orderBy(desc(issue.createdAt));
		if (followed.length > 0) {
			const asked = now();
			const moved = whole ? undefined : await listened(lookLately(there));
			const some = followed.filter(({ one }) => !moved || isNew(one, moved));
			const numbers = some.flatMap(({ one }) => one.number ?? []);
			const seen = await listened(look(there, numbers));
			const known = await readKnown(db);
			for (const { one } of some) {
				const { number } = one;
				const is = number !== null && seen.get(number);
				if (!is) continue;
				const went =
					isAsItWas(one, is, known) ||
					(await goAlong(db, subjectOf(one), project, number, is, now()));
				const at = moved?.get(number);
				if (went && at && isSettled(at, asked)) wentAlong.set(one.id, at);
			}
			await listened(lookAtReleases(db, there, now()));
		}
		await listened(followPulls(db, there, now(), whole));
	});
}

/** Looks at every issue the team is not done with, and moves what they are about. Then at the pull requests. */
export const followGitHub = (
	db: Database,
	means: Means | undefined,
	now?: () => Date
): Promise<void> => follow(db, means, true, now);

/** The same, only for what moved lately. What this misses waits for the look at everything. */
export const followWhatMoved = (
	db: Database,
	means: Means | undefined,
	now?: () => Date
): Promise<void> => follow(db, means, false, now);
