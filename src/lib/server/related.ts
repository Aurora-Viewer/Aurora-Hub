import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { readTaskNumber } from '../address.ts';
import { LISTED, MOST_RELATED, type TaskRow } from '../tasks.ts';
import { contains, searchWords } from './board.ts';
import type { Database } from './db/index.ts';
import { task, taskLink } from './db/schema.ts';
import type { Doer } from './sign-in/sessions.ts';
import { addTask, importance, readTaskRows, type NewTask } from './tasks.ts';

// Which tasks go together (docs/SPEC.md, 7.4). There is one kind of link, and it shows on both. Only who
// has the right "Manage tasks" changes them: the pages ask first.

/** Each link twice, once from each side: the task "id" is related to the task "about". */
const sides = sql`(
	select one_id as id, other_id as about from ${taskLink}
	union all
	select other_id, one_id from ${taskLink}
)`;

const isRelatedTo = (id: number): SQL =>
	sql`${task.id} in (select side.about from ${sides} as side where side.id = ${id})`;

/** In the order of the list, so what is left comes first, then what matters most. */
const listed = sql`array_position(array[${sql.join(
	LISTED.map((one) => sql`${one}`),
	sql`, `
)}]::text[], ${task.column})`;

/** The tasks this one goes with. */
export async function readRelated(db: Database, id: number): Promise<TaskRow[]> {
	const found = await readTaskRows(db, isRelatedTo(id), [listed, ...importance]);
	return found.map(({ row }) => row);
}

/** The links of these tasks that show: not those with a removed one. */
const shown = (ids: number[]) => sql`${sides} as side
	join ${task} as other on other.id = side.about and other.removed_at is null
	where side.id in (${sql.join(
		ids.map((id) => sql`${id}`),
		sql`, `
	)})`;

/** The numbers of the tasks each of these goes with, from the lowest up. */
export async function readRelatedNumbers(
	db: Database,
	ids: number[]
): Promise<Map<number, number[]>> {
	const related = new Map<number, number[]>();
	if (ids.length === 0) return related;
	const found = await db
		.select({
			id: sql`side.id`.mapWith(Number),
			about: sql`side.about`.mapWith(Number)
		})
		.from(shown(ids))
		.orderBy(sql`side.id`, sql`side.about`);
	for (const { id, about } of found) related.set(id, [...(related.get(id) ?? []), about]);
	return related;
}

/** "many": one of them would have too many. Then, as when one is gone, nothing at all changes. */
export type Relating = 'done' | 'gone' | 'itself' | 'many';
type NotRelated = Exclude<Relating, 'done'>;

/** Takes back what was changed before it. */
class GoesBack extends Error {
	readonly why: NotRelated;
	constructor(why: NotRelated) {
		super(why);
		this.why = why;
	}
}

async function allOrNothing<Done>(
	db: Database,
	change: (step: Database) => Promise<Done>
): Promise<Done | NotRelated> {
	try {
		return await db.transaction(change);
	} catch (error) {
		if (error instanceof GoesBack) return error.why;
		throw error;
	}
}

const inOrder = (one: number, other: number) => ({
	oneId: Math.min(one, other),
	otherId: Math.max(one, other)
});

async function relate(step: Database, id: number, add: number[], remove: number[]): Promise<void> {
	// Always from the lowest number up: two people who come from both sides do not wait for each other.
	const there = await step
		.select({ id: task.id, removedAt: task.removedAt })
		.from(task)
		.where(inArray(task.id, [id, ...add, ...remove]))
		.orderBy(asc(task.id))
		.for('update');
	const isThere = (one: number) => there.some((each) => each.id === one && !each.removedAt);
	if (![id, ...add].every(isThere)) throw new GoesBack('gone');
	if (remove.length > 0) {
		const links = remove.map((other) => inOrder(id, other));
		await step
			.delete(taskLink)
			.where(
				or(
					...links.map((link) =>
						and(eq(taskLink.oneId, link.oneId), eq(taskLink.otherId, link.otherId))
					)
				)
			);
	}
	if (add.length === 0) return;
	await step
		.insert(taskLink)
		.values(add.map((other) => inOrder(id, other)))
		.onConflictDoNothing();
	const full = await step
		.select({ id: sql`side.id` })
		.from(shown([id, ...add]))
		.groupBy(sql`side.id`)
		.having(sql`count(*) > ${MOST_RELATED}`);
	if (full.length > 0) throw new GoesBack('many');
}

/** Says which tasks go with this one, or not any more. All of it, or nothing. */
export async function relateTasks(
	db: Database,
	id: number,
	{ add = [], remove = [] }: { add?: number[] | undefined; remove?: number[] | undefined }
): Promise<Relating> {
	if (add.includes(id)) return 'itself';
	return allOrNothing(db, async (step) => {
		await relate(step, id, add, remove);
		return 'done' as const;
	});
}

/** Writes a task down, related to these from the start. Gives its number. */
export async function addRelated(
	db: Database,
	by: Doer,
	title: string,
	{ to, ...rest }: NewTask & { to: number[] },
	now = new Date()
): Promise<number | NotRelated> {
	return allOrNothing(db, async (step) => {
		const id = await addTask(step, by, title, rest, now);
		if (to.length > 0) await relate(step, id, to, []);
		return id;
	});
}

/** The most tasks a search offers. */
const MOST_FOUND = 8;

/** What can go with this task: by its number, its address, or words of its title. What is left first. */
export async function findToRelate(db: Database, id: number, text: string): Promise<TaskRow[]> {
	const words = searchWords(text);
	const number = readTaskNumber(text);
	if (words.length === 0 && !number) return [];
	const found = await readTaskRows(
		db,
		and(
			sql`${task.id} <> ${id}`,
			sql`not ${isRelatedTo(id)}`,
			or(
				number ? eq(task.id, number) : undefined,
				and(...words.map((word) => ilike(task.title, contains(word))))
			)
		),
		[
			...(number ? [desc(eq(task.id, number))] : []),
			sql`${task.column} in ('done', 'cancelled')`,
			desc(task.id)
		],
		MOST_FOUND
	);
	return found.map(({ row }) => row);
}
