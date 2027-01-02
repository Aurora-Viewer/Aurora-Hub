import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { boardOf } from '../board.ts';
import { typed } from '../form.ts';
import { canUndo } from '../progress.ts';
import { can, rightsOf, type Role } from '../roles.ts';
import { isTaskOver, onceTaken } from '../tasks.ts';
import { HIGHLIGHTS, HOLDERS, HOLDS, isToDo, mayTake, onceHeld, type Thing } from '../work.ts';
import { isShown } from './board.ts';
import type { Database } from './db/index.ts';
import { epic, githubAccount, person, post, task, work } from './db/schema.ts';
import { readChoices } from './members.ts';
import type { Doer, Person } from './sign-in/sessions.ts';
import { addStep, takeBack } from './steps.ts';
import { addTaskStep, takeTaskBack } from './task-steps.ts';
import {
	highlighted,
	holding,
	readHighlight,
	readHolder,
	readTaking,
	readTaskRoles
} from './work.ts';

// Giving work, taking it, letting it go, and saying what matters most (docs/SPEC.md, 7.2 and 7.3), for
// posts and for tasks. What ends a hold by itself is in work.ts.

/** Whoever does it. */
type By = Doer & Pick<Person, 'role' | 'rights'>;

interface Giving {
	/** Who held it for the person who does this. Someone else may have given it since. */
	from: string | undefined;
	to: string | undefined;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Done, or why not. "changed": it is not as they saw it any more. */
export type Given = 'done' | 'gone' | 'changed' | 'not-theirs';

/** Who holds it and who will, as a form says it: "me", the id of someone, or nobody. */
export function readGiving(form: FormData, me: string): Giving {
	const read = (field: string) => {
		const id = typed(form, field);
		return id === 'me' ? me : UUID.test(id) ? id : undefined;
	};
	return { from: read('from'), to: read('to') };
}

type Said = typeof work.$inferSelect;

type Me = Pick<Person, 'id'>;

/** A post or a task while it changes, with what differs between the two. */
interface Held {
	/** How a row of the journal names it. */
	it: { postId: number } | { taskId: number };
	isToDo: boolean;
	/** Someone has it now, and everyone sees it. Gives the step this made, if it made one. */
	goesOn(by: Doer, taken: boolean): Promise<Partial<Pick<Said, 'stepId' | 'taskStepId'>>>;
	/** That step is taken back. It stays when something else happened since. */
	goesBack(by: Me, said: Said): Promise<void>;
}

/** One change at a time on each one: the second one waits for the first. */
function hold(step: Database, thing: Thing, now: Date) {
	return typeof thing === 'number' ? holdPost(step, thing, now) : holdTask(step, thing.task, now);
}

async function holdPost(step: Database, id: number, now: Date): Promise<Held | undefined> {
	const [found] = await step
		.select({ kind: post.kind, status: post.status })
		.from(post)
		.where(and(eq(post.id, id), isShown))
		.for('update');
	return (
		found && {
			it: { postId: id },
			isToDo: isToDo(found.status),
			// As when its issue is assigned on GitHub: the hub assigns it there too (github/issues.ts).
			async goesOn(by) {
				const status = onceHeld(found.status);
				if (status === found.status) return {};
				const made = await addStep(step, id, { status, personId: by.id, createdAt: now });
				return { stepId: made.step };
			},
			async goesBack(by, { stepId }) {
				if (stepId) await takeBack(step, boardOf(found.kind), id, stepId, by.id, now);
			}
		}
	);
}

async function holdTask(step: Database, id: number, now: Date): Promise<Held | undefined> {
	const [found] = await step
		.select({ column: task.column })
		.from(task)
		.where(and(eq(task.id, id), isNull(task.removedAt)))
		.for('update');
	return (
		found && {
			it: { taskId: id },
			isToDo: !isTaskOver(found.column),
			async goesOn(by, taken) {
				const column = taken ? onceTaken(found.column) : found.column;
				if (column === found.column) return {};
				return { taskStepId: await addTaskStep(step, by, id, column, now) };
			},
			async goesBack(by, { taskStepId }) {
				if (taskStepId) await takeTaskBack(step, by, id, taskStepId, now);
			}
		}
	);
}

/** The roles it can be given to. */
const rolesFor = async (step: Database, thing: Thing): Promise<readonly Role[]> =>
	typeof thing === 'number' ? HOLDERS : readTaskRoles(step);

/** Tasks are for those who manage them, whatever else someone may do. */
const maySee = (by: By, thing: Thing) => typeof thing === 'number' || can(by, 'tasks');

/** Gives it to someone, to oneself, or to nobody. */
export async function giveTo(
	db: Database,
	by: By,
	thing: Thing,
	{ from, to }: Giving,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		if (!maySee(by, thing)) return 'not-theirs';
		const found = await hold(step, thing, now);
		if (!found) return 'gone';
		const holder = (await readHolder(step, thing))?.id;
		const gives = can(by, 'assign');
		const lets = !to && holder === by.id;
		const takes = to === by.id && !holder && mayTake(by, await readTaking(step));
		if (!gives && !lets && !takes) return holder === from ? 'not-theirs' : 'changed';
		if (holder !== from || !found.isToDo) return 'changed';
		if (holder === to) return 'done';

		const made = { ...found.it, personId: by.id, via: by.via, createdAt: now };
		if (!to) {
			const what = lets ? 'let-go' : 'unassigned';
			await step.insert(work).values({ ...made, what, aboutId: holder });
			return 'done';
		}
		const [whom] = await step.select({ role: person.role }).from(person).where(eq(person.id, to));
		if (!whom || !(await rolesFor(step, thing)).includes(whom.role)) return 'changed';
		const what = to === by.id ? 'taken' : 'assigned';
		const came = await found.goesOn(by, what === 'taken');
		await step.insert(work).values({ ...made, ...came, what, aboutId: to });
		return 'done';
	});
}

/**
 * "I'll take it", said by an agent for its owner. An agent never has the right to give work, so their
 * role says whether they may take some. What someone holds stays theirs, whoever asks.
 */
export async function takeTask(db: Database, by: By, id: number, now = new Date()): Promise<Given> {
	const thing = { task: id };
	if ((await readHolder(db, thing))?.id === by.id) return 'done';
	const gives = rightsOf(by.role, await readChoices(db)).includes('assign');
	const rights = gives ? [...by.rights, 'assign' as const] : by.rights;
	return giveTo(db, { ...by, rights }, thing, { from: undefined, to: by.id }, now);
}

/** GitHub says when something moved to the second. */
const SECOND = 1000;

/** The GitHub accounts that have an issue now, and the one the hub followed there before. */
interface OnIssue {
	before: number | null;
	there: number[];
	/** Since when the hub knows this issue, and when it last moved there. */
	since: Date;
	moved: Date;
}

/** Who gets it, now that someone changed it there. "ours" is when the team changed it here too. */
async function readNext(
	step: Database,
	holder: string | undefined,
	{ before, there }: OnIssue,
	roles: readonly Role[]
): Promise<{ id: string; githubId: number; linkedAt: Date } | 'nobody' | 'ours'> {
	const ids = before === null ? there : [...there, before];
	const known = await step
		.select({
			id: person.id,
			role: person.role,
			githubId: githubAccount.githubId,
			linkedAt: githubAccount.createdAt
		})
		.from(githubAccount)
		.innerJoin(person, eq(person.id, githubAccount.personId))
		.where(inArray(githubAccount.githubId, ids));
	if (known.find(({ githubId }) => githubId === before)?.id !== holder) return 'ours';
	return known.find((one) => one.githubId !== before && roles.includes(one.role)) ?? 'nobody';
}

/**
 * GitHub says who has the issue now. What changed there comes to the post or the task; what the team
 * changed here meanwhile stays, and goes there. Gives the account the hub follows there: the others are
 * for GitHub alone. What someone had there before the hub could know is no news.
 */
export async function bringHolder(
	step: Database,
	thing: Thing,
	onIssue: OnIssue,
	now: Date
): Promise<number | null> {
	const { before, there, since, moved } = onIssue;
	if (before !== null && there.includes(before)) return before;
	const found = await hold(step, thing, now);
	if (!found?.isToDo) return null;
	const holder = (await readHolder(step, thing))?.id;
	const next = await readNext(step, holder, onIssue, await rolesFor(step, thing));
	if (next === 'ours') return null;
	const made = { ...found.it, byGitHub: true, createdAt: now };
	if (next !== 'nobody') {
		// It did not move since the hub knows both the issue and the account.
		const already = [since, next.linkedAt].some((known) => +moved + SECOND <= +known);
		await step.insert(work).values({ ...made, what: 'assigned', aboutId: next.id, already });
		return next.githubId;
	}
	if (holder) await step.insert(work).values({ ...made, what: 'unassigned', aboutId: holder });
	return null;
}

/** The same, for who answers for an epic. */
export async function bringOwner(
	step: Database,
	epicId: number,
	onIssue: OnIssue,
	now: Date
): Promise<number | null> {
	const { before, there } = onIssue;
	if (before !== null && there.includes(before)) return before;
	const [found] = await step.select().from(epic).where(eq(epic.id, epicId)).for('update');
	if (!found || found.closedAt) return null;
	const next = await readNext(step, found.ownerId ?? undefined, onIssue, HOLDERS);
	if (next === 'ours') return null;
	const ownerId = next === 'nobody' ? null : next.id;
	// Whoever changes this epic at that moment is told: its text has another version.
	if (ownerId !== found.ownerId) {
		await step.update(epic).set({ ownerId, editedAt: now }).where(eq(epic.id, epicId));
	}
	return next === 'nobody' ? null : next.githubId;
}

/** Says that it matters most, and why if they like, or takes that away. */
export async function highlight(
	db: Database,
	by: By,
	thing: Thing,
	wanted: boolean,
	why: string | undefined,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		if (!can(by, 'assign') || !maySee(by, thing)) return 'not-theirs';
		const found = await hold(step, thing, now);
		if (!found) return 'gone';
		if (!found.isToDo) return 'changed';
		if (!wanted && !(await readHighlight(step, thing))) return 'done';
		await step.insert(work).values({
			...found.it,
			...(wanted ? { what: 'highlighted', why } : { what: 'unhighlighted' }),
			personId: by.id,
			createdAt: now
		});
		return 'done';
	});
}

/**
 * Undo: the last thing said about who holds it, or about how much it matters, within the hour and for
 * whoever did it. The status that came with it goes too. False when it is too late.
 */
export async function undoWork(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const [said] = await step.select().from(work).where(eq(work.id, id));
		const thing =
			said && (said.postId ?? (said.taskId === null ? undefined : { task: said.taskId }));
		const found = thing && (await hold(step, thing, now));
		if (!found || said.cameFrom || said.personId !== by.id || !canUndo(said.createdAt, now)) {
			return false;
		}
		const family = [HOLDS, HIGHLIGHTS].find((all) => all.some((one) => one === said.what)) ?? [];
		const [last] = await step
			.select({ id: work.id })
			.from(work)
			.where(
				and(
					typeof thing === 'number' ? eq(work.postId, thing) : eq(work.taskId, thing.task),
					inArray(work.what, family),
					isNull(work.undoneAt)
				)
			)
			.orderBy(desc(work.id))
			.limit(1);
		if (last?.id !== id) return false;
		await step.update(work).set({ undoneAt: now }).where(eq(work.id, id));
		await found.goesBack(by, said);
		return true;
	});
}

/**
 * A post that is merged into another one brings its holder there, and what makes it matter, when the
 * other one has none. Called before the merge.
 */
export async function moveWork(
	step: Database,
	from: number,
	into: number,
	by: { id: string },
	now: Date
): Promise<void> {
	const came = sql`${from}, ${by.id}::uuid, ${now.toISOString()}::timestamptz`;
	await step.execute(sql`
		insert into ${work} (post_id, what, about_id, came_from, person_id, created_at)
		select ${into}, 'assigned', person_id, ${came} from ${holding} as held
		where post_id = ${from} and not exists (select 1 from ${holding} as has where post_id = ${into})`);
	await step.execute(sql`
		insert into ${work} (post_id, what, why, came_from, person_id, created_at)
		select ${into}, 'highlighted', why, ${came} from ${highlighted} as marked
		where post_id = ${from}
			and not exists (select 1 from ${highlighted} as has where post_id = ${into})`);
}

/** The merge is undone: each has its own again. */
export async function moveWorkBack(step: Database, from: number, into: number): Promise<void> {
	await step.delete(work).where(and(eq(work.postId, into), eq(work.cameFrom, from)));
}
