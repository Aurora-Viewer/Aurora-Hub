import {
	and,
	asc,
	desc,
	eq,
	gt,
	ilike,
	inArray,
	isNull,
	lte,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { MOST_ROWS, type PictureSize } from '../board.ts';
import { issueAddress } from '../github.ts';
import { canUndo, UNDO_LASTS } from '../progress.ts';
import { can } from '../roles.ts';
import {
	BOARD,
	isTaskOver,
	LISTED,
	mayPrioritise,
	PRIORITIES,
	readOnly,
	type Column,
	type Priority,
	type Start,
	type TaskComment,
	type TaskDone,
	type TaskEvent,
	type TaskGroup,
	type TaskPage,
	type TaskRow,
	type TaskSearch
} from '../tasks.ts';
import { HOLDS, mayTake } from '../work.ts';
import { readWritten } from '../writing/written.ts';
import { contains, isShown, searchWords } from './board.ts';
import { REMOVED_LASTS } from './comments.ts';
import type { Database } from './db/index.ts';
import {
	epic,
	epicItem,
	issue,
	label,
	person,
	picture,
	post,
	task,
	taskComment,
	taskLabel,
	taskStep,
	work
} from './db/schema.ts';
import { linkEntries } from './entry-links.ts';
import type { Given } from './giving.ts';
import { issueFollowsTask } from './github/issues.ts';
import { putLabel } from './labels.ts';
import { markNames } from './names.ts';
import {
	changePictures,
	readPictureRows,
	savePictures,
	type ReadyPicture,
	type SentPictures
} from './pictures.ts';
import type { Doer, Person } from './sign-in/sessions.ts';
import { readTaskPeople } from './task-news.ts';
import { addTaskStep, takeTaskBack } from './task-steps.ts';
import {
	highlighted,
	holding,
	readDone,
	readTaking,
	readTaskRoles,
	readWorkers,
	type Placed
} from './work.ts';

// The team's own list of what there is to do (docs/SPEC.md, 7.4). Who holds a task is in work.ts, with
// the posts. Only who has the right "Manage tasks" gets anything of it: the pages ask first.

type By = Pick<Person, 'id' | 'role' | 'rights'>;

/** A task that nobody removed. */
const isThere = isNull(task.removedAt);
const isSaid = isNull(taskComment.removedAt);

/** What matters first: the highlighted ones, then the most urgent, then the newest. */
export const importance = [
	sql`marked.task_id is null`,
	desc(
		sql`coalesce(array_position(array[${sql.join(
			PRIORITIES.map((one) => sql`${one}`),
			sql`, `
		)}]::text[], ${task.priority}), 0)`
	),
	desc(task.id)
];
/** For what is over: the last one that was moved comes first. */
const movedLast = [
	desc(sql`(
		select max(step.id) from ${taskStep} as step
		where step.task_id = ${task.id} and step.undone_at is null
	)`),
	desc(task.id)
];

/** Lines of tasks, wherever they are shown, and since when someone holds them. */
export async function readTaskRows(
	db: Database,
	where: SQL | undefined,
	order: SQL[] = importance,
	rows = MOST_ROWS
): Promise<Placed<TaskRow>[]> {
	const found = await db
		.select({
			id: task.id,
			title: task.title,
			column: task.column,
			priority: task.priority,
			holder: { id: person.id, username: person.username, photo: person.photoId },
			important: sql<boolean>`marked.task_id is not null`,
			why: sql<string | null>`marked.why`,
			// No label has a space in its name.
			labels: sql<string>`(
				select coalesce(string_agg(name, ' ' order by name), '')
				from ${taskLabel} join ${label} on label_id = id where task_id = ${task.id}
			)`,
			epic: { id: epic.id, title: epic.title },
			comments: db.$count(taskComment, and(eq(taskComment.taskId, task.id), isSaid)),
			issue: { project: issue.project, number: issue.number },
			since: sql<Date | null>`held.at`.mapWith(work.createdAt)
		})
		.from(task)
		.leftJoin(sql`${holding} as held`, sql`held.task_id = ${task.id}`)
		.leftJoin(sql`${highlighted} as marked`, sql`marked.task_id = ${task.id}`)
		.leftJoin(person, eq(person.id, sql`held.person_id`))
		.leftJoin(epicItem, and(eq(epicItem.taskId, task.id), isNull(epicItem.leftAt)))
		.leftJoin(epic, eq(epic.id, epicItem.epicId))
		.leftJoin(issue, eq(issue.taskId, task.id))
		.where(and(isThere, where))
		.orderBy(...order)
		.limit(rows);
	return found.map(({ holder, important, why, labels, epic, issue, since, ...row }) => ({
		row: {
			...row,
			holder: holder ?? undefined,
			highlight: important ? { why } : undefined,
			labels: labels.split(' ').filter(Boolean),
			epic: epic ?? undefined,
			issue: issue?.number
				? { number: issue.number, address: issueAddress(issue.project, issue.number) }
				: undefined
		},
		since
	}));
}

/** What a search and the menu beside it leave in the list. */
function matching(me: string, { text, only }: Pick<TaskSearch, 'text' | 'only'>): SQL | undefined {
	const kept = readOnly(only);
	const chosen = () => {
		if (!kept) return undefined;
		if ('column' in kept) return eq(task.column, kept.column);
		if ('epic' in kept) return eq(epic.id, kept.epic);
		if ('label' in kept) {
			return sql`${task.id} in (select task_id from ${taskLabel} where label_id = ${kept.label})`;
		}
		// Nobody holds what is over: it is not work that waits for someone.
		if (kept.who === 'nobody') {
			return sql`held.person_id is null and ${task.column} not in ('done', 'cancelled')`;
		}
		return sql`held.person_id = ${kept.who === 'me' ? me : kept.who}`;
	};
	return and(
		chosen(),
		...searchWords(text).map((word) =>
			or(ilike(task.title, contains(word)), ilike(task.body, contains(word)))
		)
	);
}

/** How many there are in each column, shown or not. */
async function countColumns(db: Database, where: SQL | undefined): Promise<Map<Column, number>> {
	const found = await db
		.select({ column: task.column, total: sql<number>`count(*)`.mapWith(Number) })
		.from(task)
		.leftJoin(sql`${holding} as held`, sql`held.task_id = ${task.id}`)
		.leftJoin(epicItem, and(eq(epicItem.taskId, task.id), isNull(epicItem.leftAt)))
		.leftJoin(epic, eq(epic.id, epicItem.epicId))
		.where(and(isThere, where))
		.groupBy(task.column);
	return new Map(found.map(({ column, total }) => [column, total]));
}

/** The board: the first ones of each column, and how many there are. */
export async function readTaskBoard(
	db: Database,
	me: string,
	search: Pick<TaskSearch, 'text' | 'only'>
): Promise<TaskGroup[]> {
	const where = matching(me, search);
	const totals = await countColumns(db, where);
	return Promise.all(
		BOARD.map(async ({ column, shows }) => {
			const order = isTaskOver(column) ? movedLast : importance;
			const rows = await readTaskRows(db, and(eq(task.column, column), where), order, shows);
			return { column, rows: rows.map(({ row }) => row), total: totals.get(column) ?? 0 };
		})
	);
}

/** The list: every column, one after the other, up to that many tasks in all. */
export async function readTaskList(
	db: Database,
	me: string,
	{ text, only, rows }: Pick<TaskSearch, 'text' | 'only' | 'rows'>
): Promise<{ groups: TaskGroup[]; more: boolean }> {
	const where = matching(me, { text, only });
	const totals = await countColumns(db, where);
	const groups: TaskGroup[] = [];
	let left = rows;
	for (const column of LISTED) {
		const total = totals.get(column) ?? 0;
		if (total === 0 || left === 0) continue;
		const order = isTaskOver(column) ? movedLast : importance;
		const found = await readTaskRows(db, and(eq(task.column, column), where), order, left);
		groups.push({ column, rows: found.map(({ row }) => row), total });
		left -= found.length;
	}
	const all = [...totals.values()].reduce((sum, total) => sum + total, 0);
	return { groups, more: all > rows };
}

/** Any task from the lowest number up, for who goes through all of them. "next" is where to go on. */
export async function readTaskPart(
	db: Database,
	me: string,
	{
		text,
		only,
		column,
		after,
		rows
	}: Pick<TaskSearch, 'text' | 'only' | 'rows'> & {
		/** Besides what the menu of the page would say. */
		column?: Column | undefined;
		after: number;
	}
): Promise<{ rows: TaskRow[]; next: number | undefined; total: number }> {
	const where = and(matching(me, { text, only }), column && eq(task.column, column));
	const [found, totals] = await Promise.all([
		// One more says whether there is another part.
		readTaskRows(db, and(where, gt(task.id, after)), [asc(task.id)], rows + 1),
		countColumns(db, where)
	]);
	const part = found.slice(0, rows).map(({ row }) => row);
	return {
		rows: part,
		next: found.length > rows ? part.at(-1)?.id : undefined,
		total: [...totals.values()].reduce((sum, total) => sum + total, 0)
	};
}

export interface NewTask {
	body?: string | undefined;
	postId?: number | undefined;
	column?: Start | undefined;
}

/** Writes a task down. It waits in the backlog, or for someone to check it. Gives its number. */
export async function addTask(
	db: Database,
	by: Doer,
	title: string,
	{ body, postId, column = 'backlog' }: NewTask = {},
	now = new Date()
): Promise<number> {
	return db.transaction(async (step) => {
		const [made] = await step
			.insert(task)
			.values({ title, body, authorId: by.id, via: by.via, postId, createdAt: now })
			.returning({ id: task.id });
		if (!made) throw new Error('The database kept no task');
		await addTaskStep(step, by, made.id, column, now);
		return made.id;
	});
}

/** One change at a time on a task: the second one waits for the first. */
export async function lockTask(step: Database, id: number) {
	const [found] = await step
		.select()
		.from(task)
		.where(and(eq(task.id, id), isThere))
		.for('update');
	return found;
}

/** Puts a task in another column. */
export async function moveTask(
	db: Database,
	by: Doer,
	id: number,
	{ from, to }: { from: Column; to: Column },
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		const found = await lockTask(step, id);
		if (!found) return 'gone';
		if (found.column !== from) return 'changed';
		if (from !== to) await addTaskStep(step, by, id, to, now);
		return 'done';
	});
}

/** Undo: the last move, within the hour, for whoever made it. */
export async function undoMove(
	db: Database,
	by: { id: string },
	id: number,
	stepId: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(
		async (step) => !!(await lockTask(step, id)) && takeTaskBack(step, by, id, stepId, now)
	);
}

/** Says how much it matters, or nothing any more. */
export async function setPriority(
	db: Database,
	by: By,
	id: number,
	{ from, to }: { from: Priority | undefined; to: Priority | undefined }
): Promise<Given> {
	return db.transaction(async (step) => {
		if (!mayPrioritise(by)) return 'not-theirs';
		const found = await lockTask(step, id);
		if (!found) return 'gone';
		if (found.priority !== (from ?? null)) return 'changed';
		await step
			.update(task)
			.set({ priority: to ?? null })
			.where(eq(task.id, id));
		return 'done';
	});
}

/** Puts a label on a task, or takes it off. */
export async function setTaskLabel(
	db: Database,
	by: By,
	id: number,
	labelId: number,
	wanted: boolean,
	now = new Date()
): Promise<'done' | 'gone' | 'frozen'> {
	return db.transaction(async (step) =>
		(await lockTask(step, id)) ? putLabel(step, { task: id }, by, labelId, wanted, now) : 'gone'
	);
}

/** Which text it is: the one they saw may not be the last one any more. */
export const versionOf = ({ editedAt }: { editedAt: Date | null }): string =>
	editedAt?.toISOString() ?? 'first';

export interface TaskText {
	title: string;
	body: string;
	pictures?: SentPictures | undefined;
	/** The one they changed. */
	version: string;
}

/** Changes its title and its text. Nothing of someone else's is ever lost: "changed" keeps theirs. */
export async function editTask(
	db: Database,
	id: number,
	{ title, body, pictures, version }: TaskText,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		const found = await lockTask(step, id);
		if (!found) return 'gone';
		if (versionOf(found) !== version) return 'changed';
		const changed = pictures ? await changePictures(step, { taskId: id }, pictures) : false;
		if (changed || found.title !== title || found.body !== body) {
			await step.update(task).set({ title, body, editedAt: now }).where(eq(task.id, id));
		}
		return 'done';
	});
}

/** The post a task is for, or none any more. "gone" is about the post too. */
export async function linkTask(
	db: Database,
	id: number,
	{ from, to }: { from: number | undefined; to: number | undefined }
): Promise<Given> {
	return db.transaction(async (step) => {
		const found = await lockTask(step, id);
		if (!found) return 'gone';
		if (found.postId !== (from ?? null)) return 'changed';
		if (to && (await step.$count(post, and(eq(post.id, to), isShown))) === 0) return 'gone';
		await step
			.update(task)
			.set({ postId: to ?? null })
			.where(eq(task.id, id));
		return 'done';
	});
}

/** Takes a task away from everyone. Only the activity log still has its title. */
export async function removeTask(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		if (!(await lockTask(step, id))) return false;
		await step.update(task).set({ removedAt: now, removedBy: by.id }).where(eq(task.id, id));
		await issueFollowsTask(step, id, 'removed');
		return true;
	});
}

/** What this person removed a moment ago, and can still put back. */
const justRemoved = (me: string, id: number, now: Date) =>
	and(
		eq(task.id, id),
		eq(task.removedBy, me),
		gt(task.removedAt, new Date(now.getTime() - UNDO_LASTS))
	);

export async function readRemoved(
	db: Database,
	me: string,
	id: number,
	now = new Date()
): Promise<{ id: number; title: string } | undefined> {
	const [found] = await db
		.select({ id: task.id, title: task.title })
		.from(task)
		.where(justRemoved(me, id, now));
	return found;
}

export async function putTaskBack(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const [back] = await step
			.update(task)
			.set({ removedAt: null, removedBy: null })
			.where(justRemoved(by.id, id, now))
			.returning({ column: task.column });
		if (back) await issueFollowsTask(step, id, back.column);
		return !!back;
	});
}

/** What the team says under a task, the oldest first. */
export async function readTaskComments(
	db: Database,
	taskId: number,
	me: string,
	now = new Date()
): Promise<TaskComment[]> {
	const found = await db
		.select({ comment: taskComment, author: person.username, photo: person.photoId })
		.from(taskComment)
		.leftJoin(person, eq(person.id, taskComment.authorId))
		.where(
			and(
				eq(taskComment.taskId, taskId),
				or(
					isSaid,
					and(
						eq(taskComment.authorId, me),
						gt(taskComment.removedAt, new Date(now.getTime() - REMOVED_LASTS))
					)
				)
			)
		)
		.orderBy(asc(taskComment.id));
	const ids = found.map(({ comment }) => comment.id);
	if (ids.length === 0) return [];
	const [pictures, names] = await Promise.all([
		readPictureRows(db, inArray(picture.taskCommentId, ids)),
		readTaskPeople(db)
	]);
	return found.map(({ comment: { id, authorId, via, body, ...one }, author, photo }) => {
		const removed = one.removedAt !== null;
		return {
			id,
			author,
			via,
			photo,
			mine: authorId === me,
			written: removed ? [] : markNames(readWritten(body), names),
			typed: authorId === me && !removed ? body : '',
			pictures: removed ? [] : pictures.filter((each) => each.taskCommentId === id),
			createdAt: one.createdAt,
			edited: one.editedAt !== null,
			removed
		};
	});
}

export async function addTaskComment(
	db: Database,
	by: Doer,
	taskId: number,
	body: string,
	pictures: ReadyPicture[] = [],
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		if (!(await lockTask(step, taskId))) return false;
		const [added] = await step
			.insert(taskComment)
			.values({ taskId, authorId: by.id, via: by.via, body, createdAt: now })
			.returning({ id: taskComment.id });
		if (added) await savePictures(step, { taskCommentId: added.id }, pictures);
		return true;
	});
}

/** Nobody sees them any more, not even their author. */
export async function eraseRemovedTaskComments(db: Database, now: Date): Promise<void> {
	await db
		.delete(taskComment)
		.where(lte(taskComment.removedAt, new Date(now.getTime() - REMOVED_LASTS)));
}

/** A comment this person can change: one of their own. */
export interface OwnComment {
	task: number;
	id: number;
	by: { id: string };
}
const isOwn = ({ task: taskId, id, by }: OwnComment) =>
	and(eq(taskComment.id, id), eq(taskComment.taskId, taskId), eq(taskComment.authorId, by.id));

/** False when it is not theirs, or not there any more. */
export async function editTaskComment(
	db: Database,
	own: OwnComment,
	body: string,
	pictures?: SentPictures,
	now = new Date()
): Promise<boolean> {
	const mine = and(isOwn(own), isSaid);
	return db.transaction(async (step) => {
		const [found] = await step
			.select({ body: taskComment.body })
			.from(taskComment)
			.where(mine)
			.for('update');
		if (!found) return false;
		const changed = pictures
			? await changePictures(step, { taskCommentId: own.id }, pictures)
			: false;
		if (changed || found.body !== body) {
			await step.update(taskComment).set({ body, editedAt: now }).where(mine);
		}
		return true;
	});
}

export async function removeTaskComment(
	db: Database,
	own: OwnComment,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(taskComment)
		.set({ removedAt: now })
		.where(and(isOwn(own), isSaid))
		.returning({ id: taskComment.id });
	return done.length > 0;
}

/** Undo. False when it is too late, or when it is not theirs. */
export async function putTaskCommentBack(
	db: Database,
	own: OwnComment,
	now = new Date()
): Promise<boolean> {
	const done = await db
		.update(taskComment)
		.set({ removedAt: null })
		.where(and(isOwn(own), gt(taskComment.removedAt, new Date(now.getTime() - REMOVED_LASTS))))
		.returning({ id: taskComment.id });
	return done.length > 0;
}

/** The most lines of the history of a task. */
const MOST_EVENTS = 12;

/** Who made it, who moved it, and who worked on it: the newest first. */
async function readHistory(db: Database, id: number): Promise<TaskEvent[]> {
	const about = alias(person, 'about');
	const [steps, held] = await Promise.all([
		db
			.select({
				id: taskStep.id,
				column: taskStep.column,
				at: taskStep.createdAt,
				by: person.username,
				via: taskStep.via,
				byGitHub: taskStep.byGitHub
			})
			.from(taskStep)
			.leftJoin(person, eq(person.id, taskStep.personId))
			.where(and(eq(taskStep.taskId, id), isNull(taskStep.undoneAt)))
			.orderBy(asc(taskStep.id)),
		db
			.select({
				what: work.what,
				username: about.username,
				at: work.createdAt,
				by: person.username,
				via: work.via,
				byGitHub: work.byGitHub
			})
			.from(work)
			.leftJoin(person, eq(person.id, work.personId))
			.leftJoin(about, eq(about.id, work.aboutId))
			.where(and(eq(work.taskId, id), isNull(work.undoneAt), inArray(work.what, HOLDS)))
			.orderBy(asc(work.id))
	]);
	const events: TaskEvent[] = [
		...steps.map(({ column, at, by, via, byGitHub }, place) =>
			place === 0
				? { what: 'made' as const, at, by, via }
				: { what: 'moved' as const, column, at, by: byGitHub ? 'GitHub' : by, via }
		),
		...held.flatMap(({ what, byGitHub, ...one }) =>
			what === 'highlighted' || what === 'unhighlighted'
				? []
				: [{ ...one, what, by: byGitHub ? 'GitHub' : one.by }]
		)
	];
	return events
		.reverse()
		.sort((a, b) => b.at.getTime() - a.at.getTime())
		.slice(0, MOST_EVENTS);
}

/** The last thing this person did to it: a move, or something with its work. */
async function readTaskDone(
	db: Database,
	id: number,
	me: string,
	now: Date
): Promise<TaskDone | undefined> {
	const [held, [newest, before]] = await Promise.all([
		readDone(db, { task: id }, me, now),
		db
			.select()
			.from(taskStep)
			.where(and(eq(taskStep.taskId, id), isNull(taskStep.undoneAt)))
			.orderBy(desc(taskStep.id))
			.limit(2)
	]);
	const moved =
		before && newest?.personId === me && canUndo(newest.createdAt, now) ? newest : undefined;
	// Taking a task moves it too: one Undo takes both back.
	if (moved && (!held || held.at < moved.createdAt)) {
		return { step: moved.id, column: moved.column, at: moved.createdAt };
	}
	return held && { work: held };
}

/** A task that was just moved away from its page, and the step to take back. */
export async function readMoved(
	db: Database,
	id: number,
	me: string,
	now = new Date()
): Promise<{ id: number; title: string; column: Column; step: number | undefined } | undefined> {
	const [[found], done] = await Promise.all([
		db
			.select({ id: task.id, title: task.title, column: task.column })
			.from(task)
			.where(and(eq(task.id, id), isThere)),
		readTaskDone(db, id, me, now)
	]);
	return found && { ...found, step: done && 'step' in done ? done.step : undefined };
}

/** What a task or a test says of the post it is for. */
export const linked = {
	id: post.id,
	kind: post.kind,
	title: post.title,
	status: post.status,
	releasedIn: post.releasedIn
};

/** The page of a task, for this person of the team. */
export async function readTask(
	db: Database,
	id: number,
	who: By,
	now = new Date()
): Promise<TaskPage | undefined> {
	const [[found], [text]] = await Promise.all([
		readTaskRows(db, eq(task.id, id)),
		db
			.select({ task, author: person.username, post: linked })
			.from(task)
			.leftJoin(person, eq(person.id, task.authorId))
			.leftJoin(post, and(eq(post.id, task.postId), isShown))
			.where(and(eq(task.id, id), isThere))
	]);
	if (!found || !text) return undefined;
	const [pictures, has, open, workers, done, said, history] = await Promise.all([
		readPictureRows(db, eq(picture.taskId, id)),
		db.select({ id: taskLabel.labelId }).from(taskLabel).where(eq(taskLabel.taskId, id)),
		readTaking(db),
		can(who, 'assign')
			? readTaskRoles(db).then((roles) => readWorkers(db, who.id, roles))
			: undefined,
		readTaskDone(db, id, who.id, now),
		readTaskComments(db, id, who.id, now),
		readHistory(db, id)
	]);
	const [written = [], ...comments] = await linkEntries(db, [
		readWritten(text.task.body),
		...said.map((one) => one.written)
	]);
	return {
		...found.row,
		written,
		typed: text.task.body,
		pictures,
		version: versionOf(text.task),
		author: text.author,
		createdAt: text.task.createdAt,
		post: text.post ?? undefined,
		has: has.map((one) => one.id),
		mine: found.row.holder?.id === who.id,
		mayTake: mayTake(who, open),
		workers,
		done,
		said: said.map((one, turn) => ({ ...one, written: comments[turn] ?? [] })),
		history
	};
}

/** The tasks that are for a post, for its page. What is over comes last. */
export async function readTasksFor(db: Database, postId: number): Promise<TaskRow[]> {
	const last = sql`${task.column} in ('done', 'cancelled')`;
	const found = await readTaskRows(db, eq(task.postId, postId), [last, ...importance]);
	return found.map(({ row }) => row);
}

/** A picture of a task or of one of its comments, for whoever manages tasks. */
export async function readTaskPicture(
	db: Database,
	id: string,
	size: PictureSize,
	who: Pick<Person, 'rights'>
): Promise<Uint8Array | undefined> {
	if (!can(who, 'tasks')) return undefined;
	const [found] = await db
		.select({ file: picture[size] })
		.from(picture)
		.leftJoin(taskComment, eq(taskComment.id, picture.taskCommentId))
		.innerJoin(task, eq(task.id, sql`coalesce(${picture.taskId}, ${taskComment.taskId})`))
		.where(and(eq(picture.id, id), isThere, isSaid));
	return found?.file;
}
