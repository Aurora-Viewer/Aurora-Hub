import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { Status } from '../../board.ts';
import { issueAddress, type IssueLine } from '../../github.ts';
import { canUndo } from '../../progress.ts';
import { can } from '../../roles.ts';
import { TO_DO } from '../../work.ts';
import { readTranslated } from '../ai/english.ts';
import type { Database } from '../db/index.ts';
import {
	githubAccount,
	issue,
	label,
	picture,
	post,
	postLabel,
	postStep,
	vote,
	WANTED
} from '../db/schema.ts';
import { readLabelNames } from '../labels.ts';
import { asTyped } from '../posting.ts';
import type { Person } from '../sign-in/sessions.ts';
import { SiteAway } from '../way-out.ts';
import { holding, readHolder } from '../work.ts';
import { nameNow, readLogin } from './account.ts';
import { GitHubRefused, type Place } from './app.ts';
import { listened, readConnection, type Connection, type Means } from './connection.ts';
import { addressOf, forGitHub, issueOf, type ToTell } from './issue-text.ts';

// The issues of the posts on GitHub (docs/SPEC.md, 5.6 and 5.7). What the team decides is kept first,
// then told to GitHub: when GitHub does not answer, the hub tells it later, and nobody waits.

type Kept = typeof issue.$inferSelect;
type Wanted = (typeof WANTED)[number];

/** How it is, or will be once GitHub knows. */
const willBeOpen = ({ wanted, open }: Pick<Kept, 'wanted' | 'open'>) =>
	wanted ? wanted === 'open' : open;

/** The same, for a question to the database. */
export const isOrWillBeOpen = sql<boolean>`case when ${issue.wanted} is null then ${issue.open} else ${issue.wanted} = 'open' end`;

/** An issue for a post: a new one, or the one with that number. */
export interface Given {
	project: string;
	number?: number;
	/** Even during a bugfix freeze: for a founder. */
	anyway?: boolean;
}

/** Gives a post its issue. False when it already has one that is open. */
export async function giveIssue(
	step: Database,
	postId: number,
	by: { id: string },
	{ project, number, anyway }: Given,
	now: Date
): Promise<boolean> {
	const [had] = await step.select().from(issue).where(eq(issue.postId, postId));
	if (had && had.project === project && willBeOpen(had)) return false;
	const who = { personId: by.id, createdAt: now };
	if (had?.project === project && !number) {
		// The one it had before is opened again.
		await step
			.update(issue)
			.set({ ...who, wanted: 'open', refused: false, stage: null, unexplained: false })
			.where(eq(issue.postId, postId));
		return true;
	}
	await step.delete(issue).where(eq(issue.postId, postId));
	await step.insert(issue).values({
		...who,
		postId,
		project,
		number: number ?? null,
		made: !number,
		anyway,
		wanted: number ? null : 'open'
	});
	return true;
}

/**
 * The issue goes along with its post. Open while the team works on it, closed when it will not. "Fixed"
 * leaves it as it is: the developers close it. "undone" is when what is taken back was done.
 */
export async function issueFollows(
	step: Database,
	postId: number,
	is: Status | 'merged',
	undone?: Date
): Promise<void> {
	const [had] = await step.select().from(issue).where(eq(issue.postId, postId)).for('update');
	if (!had) return;
	if (had.unexplained) {
		// It was closed before the hub said anything: Undo leaves it so, and the queue asks again.
		if (undone || is === 'declined' || is === 'merged') return;
		await step.update(issue).set({ unexplained: false }).where(eq(issue.postId, postId));
	}
	const want = (wanted: Wanted) =>
		willBeOpen(had) === (wanted === 'open')
			? undefined
			: step.update(issue).set({ wanted, refused: false }).where(eq(issue.postId, postId));
	if (is === 'declined' || is === 'merged') await want(is);
	else if (is === 'planned' || is === 'working') await want('open');
	else if (is === 'new' || is === 'review') {
		if (had.made) await want('dropped');
		// Linked at the same time as what is taken back.
		else if (undone?.getTime() === had.createdAt.getTime()) {
			await step.delete(issue).where(eq(issue.postId, postId));
		}
		// It was there before the team decided anything: it only closes with "Not planned" or a merge.
		else await want('open');
	}
}

/**
 * The post has no issue any more. One the hub made is closed, for an hour and by who asked for it; one
 * that was linked stays as it is on GitHub.
 */
export async function leaveIssue(
	db: Database,
	postId: number,
	by: Pick<Person, 'id' | 'rights'>,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const [had] = await step.select().from(issue).where(eq(issue.postId, postId)).for('update');
		if (!had) return false;
		if (!had.made) {
			if (!can(by, 'link-github')) return false;
			await step.delete(issue).where(eq(issue.postId, postId));
			return true;
		}
		if (had.personId !== by.id || !canUndo(had.createdAt, now) || !willBeOpen(had)) return false;
		await step
			.update(issue)
			.set({ wanted: 'dropped', refused: false })
			.where(eq(issue.postId, postId));
		return true;
	});
}

/** What the page of a post says of its issue, to who works with GitHub. */
export async function readIssue(
	db: Database,
	postId: number,
	by: { id: string },
	now = new Date()
): Promise<IssueLine | undefined> {
	const [had] = await db.select().from(issue).where(eq(issue.postId, postId));
	if (!had) return undefined;
	const { number, project, made, wanted, refused, personId, createdAt } = had;
	// Taken back before GitHub ever heard of it.
	if (number === null && !willBeOpen(had)) return undefined;
	const holder = willBeOpen(had) ? await readHolder(db, postId) : undefined;
	const known = holder && (await readLogin(db, holder.id));
	return {
		number,
		address: number === null ? null : issueAddress(project, number),
		is: refused ? 'refused' : wanted ? 'waiting' : had.open ? 'open' : 'closed',
		open: willBeOpen(had),
		made,
		undoable: made && willBeOpen(had) && personId === by.id && canUndo(createdAt, now),
		unlinked: holder && !known ? holder.username : undefined,
		at: createdAt
	};
}

/** The post that already has this issue. */
export async function whoHas(
	db: Database,
	{ project, number }: { project: string; number: number }
): Promise<number | undefined> {
	const [found] = await db
		.select({ id: issue.postId })
		.from(issue)
		.where(and(eq(issue.project, project), eq(issue.number, number)));
	return found?.id;
}

/** Is there an open issue with that number? A pull request has a number too. */
export async function isOpenIssue(
	{ app, place }: Connection & { place: Place },
	number: number
): Promise<boolean> {
	const path = `/repos/${place.project}/issues/${String(number)}`;
	try {
		const found = (await listened(app.ask(place.installation, 'GET', path))) as {
			state: string;
			pull_request?: object;
		};
		return found.state === 'open' && !found.pull_request;
	} catch (reason) {
		if (reason instanceof GitHubRefused) return false;
		throw reason;
	}
}

async function readToTell(db: Database, id: number): Promise<ToTell | undefined> {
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
	return { ...found, votes, pictures, english: translated.get(id) };
}

/** Why the issue is closed, in a comment. Nothing when it was only taken back. */
async function whyClosed(
	db: Database,
	site: string,
	{ postId, wanted, project }: Kept
): Promise<string | undefined> {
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
		return `Not planned: ${why}\n\n${addressOf(site, { id: postId, kind: said.kind })}`;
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
		return `It says the same as ${same}${addressOf(site, { id: went.into, kind })}`;
	}
	return undefined;
}

/** What one round needs. */
interface Round {
	db: Database;
	site: string;
	connection: Connection & { place: Place };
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

async function make(
	{ db, site, connection }: Round,
	to: ToTell
): Promise<Pick<Kept, 'labels'> & { number: number }> {
	const { app, place } = connection;
	const path = `/repos/${place.project}/issues`;
	const labels = await readLabelNames(db, to.id);
	const wanted = { ...issueOf(site, to), labels };
	const type = to.kind === 'problem' ? 'Bug' : 'Feature';
	const ask = async (body: object) =>
		(await app.ask(place.installation, 'POST', path, body)) as { number: number };
	try {
		return { number: (await ask({ ...wanted, type })).number, labels };
	} catch (reason) {
		// An organization can have other types, or none.
		if (!(reason instanceof GitHubRefused) || reason.status !== 422) throw reason;
		return { number: (await ask(wanted)).number, labels };
	}
}

/** What was told to GitHub is over. Someone can have changed their mind meanwhile. */
async function isTold(db: Database, { postId, wanted }: Kept, now: Partial<Kept>): Promise<void> {
	await db
		.update(issue)
		.set({ ...now, refused: false, wanted: sql`nullif(${issue.wanted}, ${wanted})` })
		.where(eq(issue.postId, postId));
}

/** Tells GitHub what the hub wants of one issue. */
async function tell(round: Round, one: Kept): Promise<void> {
	const { db, site, connection } = round;
	const { app, place } = connection;
	const { postId, wanted, triedAt } = one;
	let { number } = one;
	if (number === null) {
		const to = await readToTell(db, postId);
		if (!to) return;
		await db.update(issue).set({ triedAt: new Date() }).where(eq(issue.postId, postId));
		const found = triedAt ? await findMade(round, to) : undefined;
		if (found === undefined && wanted !== 'open') {
			await db
				.delete(issue)
				.where(and(eq(issue.postId, postId), isNull(issue.number), ne(issue.wanted, 'open')));
			return;
		}
		const made = found === undefined ? await make(round, to) : { number: found };
		number = made.number;
		if (wanted === 'open') return isTold(db, one, { ...made, open: true });
		await db.update(issue).set({ number }).where(eq(issue.postId, postId));
	}
	const path = `/repos/${place.project}/issues/${String(number)}`;
	const say = (method: 'PATCH' | 'POST', to: string, body: object) =>
		app.ask(place.installation, method, to, body);
	if (wanted === 'open') {
		await say('PATCH', path, { state: 'open', state_reason: 'reopened' });
		return isTold(db, one, { open: true });
	}
	const why = await whyClosed(db, site, one);
	const reason = wanted === 'merged' ? 'duplicate' : 'not_planned';
	await say('PATCH', path, { state: 'closed', state_reason: reason });
	if (why) await say('POST', `${path}/comments`, { body: why });
	// The hub knows why.
	await isTold(db, one, { open: false, stage: 'dropped' });
}

/** The labels of a post, as its issue keeps them. */
const itsLabels = sql`array(
	select ${label.name} from ${postLabel}
	join ${label} on ${label.id} = ${postLabel.labelId}
	where ${postLabel.postId} = ${issue.postId}
	order by ${label.name} collate "C"
)`;

/** Gives the issue the labels that the team changed on the hub. */
async function tellLabels({ db, connection }: Round, postId: number): Promise<void> {
	const [had] = await db.select().from(issue).where(eq(issue.postId, postId));
	if (had?.number == null) return;
	const labels = await readLabelNames(db, postId);
	const added = labels.filter((name) => !had.labels.includes(name));
	const gone = had.labels.filter((name) => !labels.includes(name));
	if (added.length === 0 && gone.length === 0) return;
	const { app, place } = connection;
	const path = `/repos/${place.project}/issues/${String(had.number)}/labels`;
	if (added.length > 0) await app.ask(place.installation, 'POST', path, { labels: added });
	for (const name of gone) {
		try {
			await app.ask(place.installation, 'DELETE', `${path}/${encodeURIComponent(name)}`);
		} catch (reason) {
			// Someone took it off there too.
			if (!(reason instanceof GitHubRefused) || reason.status !== 404) throw reason;
		}
	}
	await db.update(issue).set({ labels, refused: false }).where(eq(issue.postId, postId));
}

/**
 * The issues, each with the GitHub account of who holds its post. Nobody does when they linked none,
 * nor once the work is over: GitHub then keeps the name of who did it.
 */
const withHolders = (db: Database) =>
	db
		.select({ one: issue, holds: githubAccount.githubId })
		.from(issue)
		.innerJoin(post, eq(post.id, issue.postId))
		.leftJoin(sql`${holding} as held`, sql`held.post_id = ${issue.postId}`)
		.leftJoin(githubAccount, eq(githubAccount.personId, sql`held.person_id`))
		.$dynamic();

/** GitHub does not have the name it should. */
const hasOther = and(
	inArray(post.status, TO_DO),
	isNull(post.hidden),
	sql`${issue.assignee} is distinct from ${githubAccount.githubId}`
);

/** Gives the issue to who holds the post here. The others who have it there keep it. */
async function tellAssignee({ db, connection }: Round, postId: number): Promise<void> {
	const [had] = await withHolders(db).where(and(eq(issue.postId, postId), hasOther));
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
	await db.update(issue).set({ assignee: holds, refused: false }).where(eq(issue.postId, postId));
}

/** Tells GitHub everything it does not know yet. "again" is for what it said no to as well. */
async function tellAll(db: Database, means: Means | undefined, again: boolean): Promise<void> {
	const waiting = await withHolders(db)
		.where(
			and(
				or(
					isNotNull(issue.wanted),
					and(isNotNull(issue.number), or(sql`${issue.labels} <> ${itsLabels}`, hasOther))
				),
				again ? undefined : eq(issue.refused, false)
			)
		)
		.orderBy(asc(issue.createdAt));
	if (waiting.length === 0 || !means) return;
	const connection = await readConnection(db, means);
	if (!connection?.place) return;
	const { place } = connection;
	const round = { db, site: means.site, connection: { ...connection, place } };
	for (const { one } of waiting) {
		// The hub was connected to another project since.
		if (one.project !== place.project) continue;
		try {
			if (one.wanted !== null) await listened(tell(round, one));
			await listened(tellLabels(round, one.postId));
			await listened(tellAssignee(round, one.postId));
		} catch (reason) {
			if (!(reason instanceof GitHubRefused)) throw reason;
			console.error('GitHub said no:', reason.message);
			await db.update(issue).set({ refused: true }).where(eq(issue.postId, one.postId));
		}
	}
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
