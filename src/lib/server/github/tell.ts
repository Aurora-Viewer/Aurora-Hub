import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { COLUMNS, isTaskOver } from '../../tasks.ts';
import { HOLDERS, TO_DO } from '../../work.ts';
import { readTranslated } from '../ai/english.ts';
import type { Database } from '../db/index.ts';
import {
	epic,
	epicItem,
	epicLabel,
	githubAccount,
	issue,
	label,
	person,
	picture,
	post,
	postLabel,
	postStep,
	task,
	taskLabel,
	vote
} from '../db/schema.ts';
import { readLabelNames } from '../labels.ts';
import { asTyped } from '../posting.ts';
import { SiteAway } from '../way-out.ts';
import { holding } from '../work.ts';
import { nameNow } from './account.ts';
import { GitHubRefused, type Place } from './app.ts';
import { listened, readConnection, type Connection, type Means } from './connection.ts';
import { addressOf, forGitHub, issueOf, postAddressOf, type ToTell } from './issue-text.ts';
import { isOrWillBeOpen, subjectOf, type Kept } from './issues.ts';

// Tells GitHub what the hub decided about its issues (docs/SPEC.md, 8.2): open or closed, their labels,
// who has them, and which one is a part of which. What was not told stays to tell.

/** What one round needs. */
interface Round {
	db: Database;
	site: string;
	connection: Connection & { place: Place };
}

async function readPost(db: Database, id: number): Promise<ToTell | undefined> {
	const [found] = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			body: post.body,
			steps: post.steps,
			viewer: post.viewer,
			why: post.why
		})
		.from(post)
		.where(eq(post.id, id));
	if (!found) return undefined;
	const [votes, pictures, translated] = await Promise.all([
		db.$count(vote, eq(vote.postId, id)),
		db.$count(picture, eq(picture.postId, id)),
		readTranslated(db, [id])
	]);
	return { of: 'post', ...found, votes, pictures, english: translated.get(id) };
}

async function readTask(db: Database, id: number, project: string): Promise<ToTell | undefined> {
	const [found] = await db
		.select({
			id: task.id,
			title: task.title,
			body: task.body,
			pictures: db.$count(picture, eq(picture.taskId, id)),
			about: { id: post.id, kind: post.kind },
			number: issue.number
		})
		.from(task)
		.leftJoin(post, and(eq(post.id, task.postId), isNull(post.hidden)))
		.leftJoin(issue, and(eq(issue.postId, post.id), eq(issue.project, project)))
		.where(eq(task.id, id));
	if (!found) return undefined;
	const { about, number, ...one } = found;
	return { of: 'task', ...one, about: about ? { ...about, number } : undefined };
}

async function readToTell(db: Database, one: Kept): Promise<ToTell | undefined> {
	const subject = subjectOf(one);
	if (typeof subject === 'number') return readPost(db, subject);
	if ('task' in subject) return readTask(db, subject.task, one.project);
	const [found] = await db
		.select({ id: epic.id, title: epic.title, goal: epic.goal, release: epic.release })
		.from(epic)
		.where(eq(epic.id, subject.epic));
	return found && { of: 'epic', ...found };
}

/** Why the issue of a post is closed, in a comment. Nothing when it was only taken back. */
async function whyClosed(
	db: Database,
	site: string,
	{ postId, wanted, project }: Kept
): Promise<string | undefined> {
	if (postId === null) return undefined;
	if (wanted === 'declined') {
		const [said] = await db
			.select({ kind: post.kind, text: postStep.text })
			.from(postStep)
			.innerJoin(post, eq(post.id, postStep.postId))
			.where(and(eq(postStep.postId, postId), eq(postStep.status, 'declined')))
			.orderBy(desc(postStep.id))
			.limit(1);
		if (!said) return undefined;
		const why = forGitHub(asTyped(said.text ?? ''));
		return `Not planned: ${why}\n\n${postAddressOf(site, { id: postId, kind: said.kind })}`;
	}
	if (wanted === 'merged') {
		const [went] = await db
			.select({ into: post.mergedInto, kind: post.kind })
			.from(post)
			.where(eq(post.id, postId));
		if (!went?.into) return undefined;
		const [there] = await db
			.select({ kind: post.kind, number: issue.number })
			.from(post)
			.leftJoin(issue, and(eq(issue.postId, post.id), eq(issue.project, project)))
			.where(eq(post.id, went.into));
		const same = there?.number ? `#${String(there.number)}, ` : '';
		const kind = there?.kind ?? went.kind;
		return `It says the same as ${same}${postAddressOf(site, { id: went.into, kind })}`;
	}
	return undefined;
}

/** GitHub made it, and its answer was lost on the way. */
async function findMade({ site, connection }: Round, to: ToTell): Promise<number | undefined> {
	const { app, place, keys } = connection;
	const by = encodeURIComponent(`${keys.slug}[bot]`);
	const path = `/repos/${place.project}/issues?state=all&per_page=100&creator=${by}`;
	const recent = (await app.ask(place.installation, 'GET', path)) as {
		number: number;
		body: string | null;
	}[];
	const from = `${addressOf(site, to)}\n`;
	return recent.find(({ body }) => body?.includes(from))?.number;
}

/** What kind of issue it is there. A task is what its labels say, when they say it. */
function typeOf(to: ToTell, labels: string[]): string {
	if (to.of === 'epic') return 'Epic';
	const isBug = to.of === 'post' ? to.kind === 'problem' : labels.includes('fix');
	if (isBug) return 'Bug';
	return to.of === 'post' || labels.includes('feature') ? 'Feature' : 'Task';
}

async function make(
	{ db, site, connection }: Round,
	one: Kept,
	to: ToTell
): Promise<Pick<Kept, 'labels'> & { number: number }> {
	const { app, place } = connection;
	const path = `/repos/${place.project}/issues`;
	const labels = await readLabelNames(db, subjectOf(one));
	const wanted = { ...issueOf(site, to), labels };
	const ask = async (body: object) =>
		(await app.ask(place.installation, 'POST', path, body)) as { number: number };
	try {
		return { number: (await ask({ ...wanted, type: typeOf(to, labels) })).number, labels };
	} catch (reason) {
		// An organization can have other types, or none.
		if (!(reason instanceof GitHubRefused) || reason.status !== 422) throw reason;
		return { number: (await ask(wanted)).number, labels };
	}
}

/** What was told to GitHub is over. Someone can have changed their mind meanwhile. */
async function isTold(db: Database, { id, wanted }: Kept, now: Partial<Kept>): Promise<void> {
	await db
		.update(issue)
		.set({ ...now, refused: false, wanted: sql`nullif(${issue.wanted}, ${wanted})` })
		.where(eq(issue.id, id));
}

/** Tells GitHub what the hub wants of one issue. */
async function tell(round: Round, one: Kept): Promise<void> {
	const { db, site, connection } = round;
	const { app, place } = connection;
	const { id, wanted, triedAt } = one;
	let { number } = one;
	if (number === null) {
		const to = await readToTell(db, one);
		if (!to) return;
		await db.update(issue).set({ triedAt: new Date() }).where(eq(issue.id, id));
		const found = triedAt ? await findMade(round, to) : undefined;
		if (found === undefined && wanted !== 'open') {
			const isUnheard = and(eq(issue.id, id), isNull(issue.number), ne(issue.wanted, 'open'));
			await db.delete(issue).where(isUnheard);
			return;
		}
		const made = found === undefined ? await make(round, one, to) : { number: found };
		number = made.number;
		if (wanted === 'open') return isTold(db, one, { ...made, open: true });
		await db.update(issue).set({ number }).where(eq(issue.id, id));
	}
	const path = `/repos/${place.project}/issues/${String(number)}`;
	const say = (method: 'PATCH' | 'POST', to: string, body: object) =>
		app.ask(place.installation, method, to, body);
	if (wanted === 'open') {
		await say('PATCH', path, { state: 'open', state_reason: 'reopened' });
		// How far it was before does not count any more.
		return isTold(db, one, { open: true, stage: null });
	}
	const why = await whyClosed(db, site, one);
	const reason =
		wanted === 'merged' ? 'duplicate' : wanted === 'done' ? 'completed' : 'not_planned';
	await say('PATCH', path, { state: 'closed', state_reason: reason });
	if (why) await say('POST', `${path}/comments`, { body: why });
	// The hub knows why.
	await isTold(db, one, { open: false, stage: wanted === 'done' ? 'done' : 'dropped' });
}

/** The labels of what it is about, as its issue keeps them. */
const itsLabels = sql`array(
	select ${label.name} from ${label} where ${label.id} in (
		select label_id from ${postLabel} where post_id = ${issue.postId}
		union all select label_id from ${taskLabel} where task_id = ${issue.taskId}
		union all select label_id from ${epicLabel} where epic_id = ${issue.epicId}
	)
	order by ${label.name} collate "C"
)`;

/** Someone still wants it: nobody took the issue back, nor removed the task. */
const isWanted = and(eq(issue.undone, false), isNull(task.removedAt));

/** Gives the issue the labels that the team changed on the hub. */
async function tellLabels({ db, connection }: Round, id: number): Promise<void> {
	const [had] = await withHolders(db).where(and(eq(issue.id, id), isWanted));
	if (had?.one.number == null) return;
	const { one } = had;
	const labels = await readLabelNames(db, subjectOf(one));
	const added = labels.filter((name) => !one.labels.includes(name));
	const gone = one.labels.filter((name) => !labels.includes(name));
	if (added.length === 0 && gone.length === 0) return;
	const { app, place } = connection;
	const path = `/repos/${place.project}/issues/${String(one.number)}/labels`;
	if (added.length > 0) await app.ask(place.installation, 'POST', path, { labels: added });
	for (const name of gone) {
		await unlessGone(app.ask(place.installation, 'DELETE', `${path}/${encodeURIComponent(name)}`));
	}
	await db.update(issue).set({ labels, refused: false }).where(eq(issue.id, id));
}

/** Someone may have taken it off there too. */
async function unlessGone(asked: Promise<unknown>): Promise<void> {
	try {
		await asked;
	} catch (reason) {
		if (!(reason instanceof GitHubRefused) || reason.status !== 404) throw reason;
	}
}

/**
 * The issues, each with the GitHub account of who holds what it is about, or answers for it. Nobody does
 * when they linked none, nor once the work is over: GitHub then keeps the name of who did it.
 */
const withHolders = (db: Database) =>
	db
		.select({ one: issue, holds: githubAccount.githubId })
		.from(issue)
		.leftJoin(post, eq(post.id, issue.postId))
		.leftJoin(task, eq(task.id, issue.taskId))
		.leftJoin(epic, eq(epic.id, issue.epicId))
		.leftJoin(
			sql`${holding} as held`,
			sql`held.post_id = ${issue.postId} or held.task_id = ${issue.taskId}`
		)
		.leftJoin(person, and(eq(person.id, epic.ownerId), inArray(person.role, HOLDERS)))
		.leftJoin(
			githubAccount,
			eq(githubAccount.personId, sql`coalesce(held.person_id, ${person.id})`)
		)
		.$dynamic();

/** Someone can work on it. A task that waits for its check has an issue that is closed. */
const isToDo = or(
	and(inArray(post.status, TO_DO), isNull(post.hidden)),
	and(
		isOrWillBeOpen,
		or(
			inArray(
				task.column,
				COLUMNS.filter((column) => !isTaskOver(column))
			),
			and(isNotNull(epic.id), isNull(epic.closedAt))
		)
	)
);

/** GitHub does not have the name it should. */
const hasOther = and(
	isWanted,
	isToDo,
	sql`${issue.assignee} is distinct from ${githubAccount.githubId}`
);

/** Gives the issue to who holds it here. The others who have it there keep it. */
async function tellAssignee({ db, connection }: Round, id: number): Promise<void> {
	const [had] = await withHolders(db).where(and(eq(issue.id, id), hasOther));
	if (had?.one.number == null) return;
	const { app, place } = connection;
	const { holds, one } = had;
	const path = `/repos/${place.project}/issues/${String(one.number)}/assignees`;
	const ask = async (method: 'POST' | 'DELETE', id: number) => {
		const login = await nameNow(db, app, place.installation, id);
		if (!login) return [];
		const body = { assignees: [login] };
		const now = await app.ask(place.installation, method, path, body);
		return (now as { assignees: { id: number }[] }).assignees;
	};
	if (one.assignee !== null) await ask('DELETE', one.assignee);
	if (holds !== null && !(await ask('POST', holds)).some(({ id }) => id === holds)) {
		// It says nothing when that account cannot have an issue of this project.
		throw new GitHubRefused(422, path, 'That account is not one of the project');
	}
	await db.update(issue).set({ assignee: holds, refused: false }).where(eq(issue.id, id));
}

/** The number of the issue of the epic it is in, once that one has one. */
const itsParent = sql<number | null>`(
	select above.number from ${epicItem} as item
	join ${issue} as above on above.epic_id = item.epic_id
	where item.left_at is null and above.project = ${issue.project} and not above.undone
		and (item.post_id = ${issue.postId} or item.task_id = ${issue.taskId})
)`;

/** GitHub does not have it under the issue it should. */
const isElsewhere = and(
	isWanted,
	isNotNull(issue.number),
	sql`${issue.parent} is distinct from ${itsParent}`
);

/** Puts the issue under the one of its epic, or takes it out of there. */
async function tellParent({ db, connection }: Round, one: Kept): Promise<void> {
	const { id, number, parent } = one;
	const [had] = await db
		.select({ into: itsParent.mapWith(Number) })
		.from(issue)
		.leftJoin(task, eq(task.id, issue.taskId))
		.where(and(eq(issue.id, id), isElsewhere));
	if (!had) return;
	const { app, place } = connection;
	const into: number | null = had.into;
	const issues = `/repos/${place.project}/issues`;
	const ask = (method: 'GET' | 'POST' | 'DELETE', path: string, body?: object) =>
		app.ask(place.installation, method, `${issues}/${path}`, body);
	// GitHub wants the number that no page shows.
	const its = (await ask('GET', String(number))) as { id: number };
	const about = { sub_issue_id: its.id };
	if (into !== null) {
		await ask('POST', `${String(into)}/sub_issues`, { ...about, replace_parent: true });
	} else {
		await unlessGone(ask('DELETE', `${String(parent)}/sub_issue`, about));
	}
	await db.update(issue).set({ parent: into, refused: false }).where(eq(issue.id, id));
}

/** Tells GitHub everything it does not know yet. "again" is for what it said no to as well. */
async function tellAll(db: Database, means: Means | undefined, again: boolean): Promise<void> {
	const isAsked = again ? undefined : eq(issue.refused, false);
	const read = (where: ReturnType<typeof and>) =>
		withHolders(db).where(and(where, isAsked)).orderBy(asc(issue.createdAt), asc(issue.id));
	const hasOtherLabels = and(isWanted, sql`${issue.labels} <> ${itsLabels}`);
	const waiting = await read(
		or(
			isNotNull(issue.wanted),
			and(isNotNull(issue.number), or(hasOtherLabels, hasOther)),
			isElsewhere
		)
	);
	if (waiting.length === 0 || !means) return;
	const connection = await readConnection(db, means);
	if (!connection?.place) return;
	const { place } = connection;
	const round = { db, site: means.site, connection: { ...connection, place } };
	const each = async (found: typeof waiting, say: (one: Kept) => Promise<void>) => {
		for (const { one } of found) {
			// The hub was connected to another project since.
			if (one.project !== place.project) continue;
			try {
				await listened(say(one));
			} catch (reason) {
				if (!(reason instanceof GitHubRefused)) throw reason;
				console.error('GitHub said no:', reason.message);
				await db.update(issue).set({ refused: true }).where(eq(issue.id, one.id));
			}
		}
	};
	await each(waiting, async (one) => {
		if (one.wanted !== null) await tell(round, one);
		await tellLabels(round, one.id);
		await tellAssignee(round, one.id);
	});
	// Once every issue has its number, the one of an epic too.
	await each(await read(isElsewhere), (one) => tellParent(round, one));
}

let line: Promise<unknown> = Promise.resolve();

/** One at a time: two rounds together would make two issues, or read one that just changed. */
export function inTurn(round: () => Promise<void>): Promise<void> {
	const turn = line.then(round);
	line = turn.catch(() => undefined);
	return turn;
}

export const tellGitHub = (db: Database, means: Means | undefined, again = false) =>
	inTurn(() => tellAll(db, means, again));

/** Someone waits for their page: a few seconds, not more. GitHub hears the rest later. */
const PATIENCE = 4000;

/** After what the team did: most of the time, GitHub knows before the page is back. */
export async function tellGitHubNow(db: Database, means: Means | undefined): Promise<void> {
	let timer: NodeJS.Timeout | undefined;
	const enough = new Promise<void>((resolve) => (timer = setTimeout(resolve, PATIENCE)));
	const told = tellGitHub(db, means).catch((reason: unknown) => {
		if (!(reason instanceof SiteAway)) console.error('GitHub:', reason);
	});
	await Promise.race([told, enough]);
	clearTimeout(timer);
}
