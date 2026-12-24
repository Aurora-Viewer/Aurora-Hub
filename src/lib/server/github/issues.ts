import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { Status } from '../../board.ts';
import { issueAddress, type IssueLine, type Subject } from '../../github.ts';
import { canUndo } from '../../progress.ts';
import { can } from '../../roles.ts';
import type { Column } from '../../tasks.ts';
import type { Database } from '../db/index.ts';
import { issue, task, type WANTED } from '../db/schema.ts';
import type { Doer, Person } from '../sign-in/sessions.ts';
import { readHolder, readOwner } from '../work.ts';
import { readLogin } from './account.ts';
import { GitHubRefused, type Place } from './app.ts';
import { listened, type Connection } from './connection.ts';

// The issues of the posts, the tasks and the epics on GitHub (docs/SPEC.md, 5.6, 5.7 and 8.2). What the
// team decides is kept here first, then told to GitHub (tell.ts): when GitHub does not answer, the hub
// tells it later, and nobody waits.

export type Kept = typeof issue.$inferSelect;
type Wanted = (typeof WANTED)[number];

/** What an issue is about, as its row names it. */
function named(subject: Subject): Partial<Pick<Kept, 'postId' | 'taskId' | 'epicId'>> {
	if (typeof subject === 'number') return { postId: subject };
	return 'task' in subject ? { taskId: subject.task } : { epicId: subject.epic };
}

/** The other way round. */
export function subjectOf({
	postId,
	taskId,
	epicId
}: Pick<Kept, 'postId' | 'taskId' | 'epicId'>): Subject {
	if (postId !== null) return postId;
	if (taskId !== null) return { task: taskId };
	if (epicId !== null) return { epic: epicId };
	throw new Error('An issue about nothing');
}

/** Its row, for a question to the database. */
export function isIts(subject: Subject) {
	if (typeof subject === 'number') return eq(issue.postId, subject);
	return 'task' in subject ? eq(issue.taskId, subject.task) : eq(issue.epicId, subject.epic);
}

/** How it is, or will be once GitHub knows. */
const willBeOpen = ({ wanted, open }: Pick<Kept, 'wanted' | 'open'>) =>
	wanted ? wanted === 'open' : open;

/** The same, for a question to the database. */
export const isOrWillBeOpen = sql<boolean>`case when ${issue.wanted} is null then ${issue.open} else ${issue.wanted} = 'open' end`;

/** GitHub knows it, open or not. */
export const hasIssue = async (db: Database, subject: Subject): Promise<boolean> =>
	(await db.$count(issue, and(isIts(subject), isNotNull(issue.number)))) > 0;

/** An issue for something: a new one, or the one with that number. */
export interface Given {
	project: string;
	number?: number;
	/** Even during a bugfix freeze: for a founder. */
	anyway?: boolean;
}

/**
 * Gives a post, a task or an epic its issue. False when it already has one that is open. Nobody gave it
 * one that came with the import.
 */
export async function giveIssue(
	step: Database,
	subject: Subject,
	by: Doer | undefined,
	{ project, number, anyway }: Given,
	now: Date
): Promise<boolean> {
	const [had] = await step.select().from(issue).where(isIts(subject));
	if (had && had.project === project && willBeOpen(had)) return false;
	const who = { personId: by?.id ?? null, via: by?.via ?? null, createdAt: now };
	if (had?.project === project && !number) {
		// The one it had before is opened again.
		const again = { wanted: 'open', refused: false, undone: false } as const;
		await step
			.update(issue)
			.set({ ...who, ...again, stage: null, unexplained: false })
			.where(eq(issue.id, had.id));
		return true;
	}
	if (number) {
		// A task that someone removed does not keep it.
		const gone = step.select({ id: task.id }).from(task).where(isNotNull(task.removedAt));
		const isThatOne = and(eq(issue.project, project), eq(issue.number, number));
		await step.delete(issue).where(and(isThatOne, inArray(issue.taskId, gone)));
	}
	await step.delete(issue).where(isIts(subject));
	await step.insert(issue).values({
		...who,
		...named(subject),
		project,
		number: number ?? null,
		made: !number,
		anyway,
		wanted: number ? null : 'open'
	});
	return true;
}

async function lock(step: Database, subject: Subject): Promise<Kept | undefined> {
	const [had] = await step.select().from(issue).where(isIts(subject)).for('update');
	return had;
}

/** Opens it or closes it, unless it is so already. */
async function want(step: Database, had: Kept, wanted: Wanted): Promise<void> {
	const isSo = willBeOpen(had) === (wanted === 'open');
	// Closed for another reason than the one GitHub is about to hear.
	const isOther = had.wanted !== null && had.wanted !== wanted;
	if (isSo && !isOther) return;
	await step.update(issue).set({ wanted, refused: false }).where(eq(issue.id, had.id));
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
	const had = await lock(step, postId);
	if (!had) return;
	if (had.unexplained) {
		// It was closed before the hub said anything: Undo leaves it so, and the queue asks again.
		if (undone || is === 'declined' || is === 'merged') return;
		await step.update(issue).set({ unexplained: false }).where(eq(issue.id, had.id));
	}
	if (is === 'declined' || is === 'merged') await want(step, had, is);
	else if (is === 'planned' || is === 'working') await want(step, had, 'open');
	else if (is === 'new' || is === 'review') {
		if (had.made) await want(step, had, 'dropped');
		// Linked at the same time as what is taken back.
		else if (undone?.getTime() === had.createdAt.getTime()) {
			await step.delete(issue).where(eq(issue.id, had.id));
		}
		// It was there before the team decided anything: it only closes with "Not planned" or a merge.
		else await want(step, had, 'open');
	}
}

/**
 * The issue goes along with its task: closed when it is done or cancelled, open otherwise. A task that
 * is removed leaves one that was linked as it is on GitHub.
 */
export async function issueFollowsTask(
	step: Database,
	taskId: number,
	is: Column | 'removed'
): Promise<void> {
	const had = await lock(step, { task: taskId });
	if (!had || had.undone) return;
	if (is === 'done') await want(step, had, 'done');
	else if (is === 'cancelled' || (is === 'removed' && had.made)) await want(step, had, 'dropped');
	// Its change came in: what is left is to look at it on the grid.
	else if (is !== 'removed' && !(is === 'check' && had.stage === 'done')) {
		await want(step, had, 'open');
	}
}

/** The issue of an epic is closed with it, and opened again with it. */
export async function issueFollowsEpic(
	step: Database,
	epicId: number,
	isOpen: boolean
): Promise<void> {
	const had = await lock(step, { epic: epicId });
	if (had && !had.undone) await want(step, had, isOpen ? 'open' : 'done');
}

/**
 * It has no issue any more. One the hub made is closed, for an hour and by who asked for it; one that
 * was linked stays as it is on GitHub.
 */
export async function leaveIssue(
	db: Database,
	subject: Subject,
	by: Pick<Person, 'id' | 'rights'>,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const had = await lock(step, subject);
		if (!had) return false;
		if (!had.made) {
			if (!can(by, 'link-github')) return false;
			await step.delete(issue).where(eq(issue.id, had.id));
			return true;
		}
		if (had.personId !== by.id || !canUndo(had.createdAt, now) || !willBeOpen(had)) return false;
		await step
			.update(issue)
			.set({ wanted: 'dropped', refused: false, undone: true })
			.where(eq(issue.id, had.id));
		return true;
	});
}

/** What a page says of the issue of something, to who works with GitHub. */
export async function readIssue(
	db: Database,
	subject: Subject,
	by: { id: string },
	now = new Date()
): Promise<IssueLine | undefined> {
	const [had] = await db.select().from(issue).where(isIts(subject));
	if (!had) return undefined;
	const { number, project, made, wanted, refused, personId, createdAt } = had;
	// Taken back before GitHub ever heard of it.
	if (number === null && !willBeOpen(had)) return undefined;
	const isEpic = typeof subject !== 'number' && 'epic' in subject;
	const read = () => (isEpic ? readOwner(db, subject.epic) : readHolder(db, subject));
	const holder = willBeOpen(had) ? await read() : undefined;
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

/** What already has this issue. */
export async function whoHas(
	db: Database,
	{ project, number }: { project: string; number: number }
): Promise<Subject | undefined> {
	const [found] = await db
		.select({ one: issue })
		.from(issue)
		.leftJoin(task, eq(task.id, issue.taskId))
		.where(
			and(
				eq(issue.project, project),
				eq(issue.number, number),
				or(isNull(issue.taskId), isNull(task.removedAt))
			)
		);
	return found && subjectOf(found.one);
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
