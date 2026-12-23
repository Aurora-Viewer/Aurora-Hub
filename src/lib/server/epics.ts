import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { can } from '../roles.ts';
import {
	isTaskOver,
	type EpicFound,
	type EpicItem,
	type EpicName,
	type EpicPage,
	type EpicRow,
	type LinkedPost,
	type TaskRow
} from '../tasks.ts';
import { HOLDERS, isToDo, type Thing } from '../work.ts';
import { contains, isShown, searchWords } from './board.ts';
import type { Database } from './db/index.ts';
import { epic, epicItem, epicLabel, label, person, post, task } from './db/schema.ts';
import type { Given } from './giving.ts';
import type { Person } from './sign-in/sessions.ts';
import { lockTask, readTaskRows, versionOf } from './tasks.ts';
import { holding } from './work.ts';

// The epics: big pieces of work that group tasks, problems and ideas (docs/SPEC.md, 7.3). Whoever
// manages tasks reads them; the right "Manage epics" changes them.

type By = Pick<Person, 'id' | 'rights'>;

/** An epic that is not closed. */
const isOpen = isNull(epic.closedAt);

/** What counts in the progress of an epic: what was dropped on the way does not. */
const counts = sql`(
	select item.epic_id, count(*) as total,
		count(*) filter (where coalesce(one.in_column = 'done', about.status in ('fixed', 'released'))) as done
	from ${epicItem} as item
	left join ${task} as one on one.id = item.task_id
	left join ${post} as about on about.id = item.post_id
	where item.left_at is null
		and ((one.removed_at is null and one.in_column <> 'cancelled')
			or (about.hidden is null and about.status <> 'declined'))
	group by item.epic_id
)`;

async function readRows(
	db: Database,
	where: ReturnType<typeof and>
): Promise<
	(EpicRow & Pick<typeof epic.$inferSelect, 'goal' | 'editedAt' | 'createdAt' | 'authorId'>)[]
> {
	const found = await db
		.select({
			id: epic.id,
			title: epic.title,
			goal: epic.goal,
			release: epic.release,
			highlighted: epic.highlighted,
			why: epic.why,
			owner: { id: person.id, username: person.username, photo: person.photoId },
			labels: sql<string>`(
				select coalesce(string_agg(name, ' ' order by name), '')
				from ${epicLabel} join ${label} on label_id = id where epic_id = ${epic.id}
			)`,
			done: sql<number>`coalesce(counts.done, 0)`.mapWith(Number),
			total: sql<number>`coalesce(counts.total, 0)`.mapWith(Number),
			authorId: epic.authorId,
			createdAt: epic.createdAt,
			editedAt: epic.editedAt,
			closedAt: epic.closedAt
		})
		.from(epic)
		.leftJoin(sql`${counts} as counts`, sql`counts.epic_id = ${epic.id}`)
		.leftJoin(person, eq(person.id, epic.ownerId))
		.where(where)
		.orderBy(desc(epic.closedAt), desc(epic.highlighted), desc(epic.id));
	return found.map(({ highlighted, why, owner, labels, ...row }) => ({
		...row,
		owner: owner ?? undefined,
		// Once it is closed, it does not matter most.
		highlight: highlighted && !row.closedAt ? { why } : undefined,
		labels: labels.split(' ').filter(Boolean)
	}));
}

/** The epics, those that are closed or the others. The highlighted ones come first. */
export const readEpics = (db: Database, closed = false): Promise<EpicRow[]> =>
	readRows(db, closed ? isNotNull(epic.closedAt) : isOpen);

export const countClosedEpics = (db: Database): Promise<number> =>
	db.$count(epic, isNotNull(epic.closedAt));

/** The ones something can be put in, for a menu. */
export const readEpicNames = (db: Database): Promise<EpicName[]> =>
	db
		.select({ id: epic.id, title: epic.title })
		.from(epic)
		.where(isOpen)
		.orderBy(asc(epic.title), asc(epic.id));

const isIn = (thing: Thing) =>
	and(
		typeof thing === 'number' ? eq(epicItem.postId, thing) : eq(epicItem.taskId, thing.task),
		isNull(epicItem.leftAt)
	);

/** The epic a post or a task is in. */
export async function readEpicOf(db: Database, thing: Thing): Promise<EpicName | undefined> {
	const [found] = await db
		.select({ id: epic.id, title: epic.title })
		.from(epicItem)
		.innerJoin(epic, eq(epic.id, epicItem.epicId))
		.where(isIn(thing));
	return found;
}

/** What is in an epic, what is left first. */
async function readItems(db: Database, id: number): Promise<EpicItem[]> {
	const [tasks, posts] = await Promise.all([
		readTaskRows(db, eq(epic.id, id)),
		readPosts(db, and(eq(epicItem.epicId, id), isNull(epicItem.leftAt)))
	]);
	const items: EpicItem[] = [
		...tasks.map(({ row }) => taskItem(row)),
		...posts.map(({ found }) => found)
	];
	return items.sort((a, b) => Number(a.over) - Number(b.over));
}

const taskItem = ({ id, title, column, holder }: TaskRow): EpicItem => ({
	of: 'task',
	id,
	title,
	column,
	over: isTaskOver(column),
	holder: holder?.username
});

const postItem = ({ holder, ...one }: LinkedPost & { holder: string | null }): EpicItem => ({
	of: 'post',
	...one,
	over: !isToDo(one.status),
	holder: holder ?? undefined
});

/** Some posts, with the epic each one is in. */
async function readPosts(db: Database, where: ReturnType<typeof and>, rows = 200) {
	const found = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			status: post.status,
			releasedIn: post.releasedIn,
			holder: person.username,
			epic: { id: epic.id, title: epic.title }
		})
		.from(post)
		.leftJoin(epicItem, and(eq(epicItem.postId, post.id), isNull(epicItem.leftAt)))
		.leftJoin(epic, eq(epic.id, epicItem.epicId))
		.leftJoin(sql`${holding} as held`, sql`held.post_id = ${post.id}`)
		.leftJoin(person, eq(person.id, sql`held.person_id`))
		.where(and(isShown, where))
		.orderBy(desc(post.id))
		.limit(rows);
	return found.map(({ epic, ...row }) => ({ found: postItem(row), epic: epic ?? undefined }));
}

/** The page of an epic. */
export async function readEpic(db: Database, id: number): Promise<EpicPage | undefined> {
	const [found] = await readRows(db, eq(epic.id, id));
	if (!found) return undefined;
	const { goal, editedAt, createdAt, authorId, ...row } = found;
	const [items, has, [author]] = await Promise.all([
		readItems(db, id),
		db.select({ id: epicLabel.labelId }).from(epicLabel).where(eq(epicLabel.epicId, id)),
		authorId ? db.select({ name: person.username }).from(person).where(eq(person.id, authorId)) : []
	]);
	return {
		...row,
		goal,
		createdAt,
		version: versionOf({ editedAt }),
		has: has.map((one) => one.id),
		author: author?.name ?? null,
		items
	};
}

/** The most tasks a search offers, and the most posts. */
const MOST_FOUND = 8;

/** What is not in this epic yet and says these words, tasks first. What is over is left out. */
export async function findForEpic(db: Database, id: number, text: string): Promise<EpicFound[]> {
	const words = searchWords(text);
	if (words.length === 0) return [];
	const isElsewhere = or(isNull(epicItem.id), ne(epicItem.epicId, id));
	const [tasks, posts] = await Promise.all([
		readTaskRows(
			db,
			and(
				isElsewhere,
				sql`${task.column} not in ('done', 'cancelled')`,
				...words.map((word) => ilike(task.title, contains(word)))
			),
			[desc(task.id)],
			MOST_FOUND
		),
		readPosts(
			db,
			and(
				isElsewhere,
				sql`${post.status} not in ('fixed', 'released', 'declined')`,
				...words.map((word) => ilike(post.title, contains(word)))
			),
			MOST_FOUND
		)
	]);
	return [
		...tasks.map(({ row }) => ({ ...taskItem(row), epic: row.epic })),
		...posts.map(({ found, epic }) => ({ ...found, epic }))
	];
}

/** What a post or a task is called, for the words that say what became of it. */
export async function readTitleOf(db: Database, thing: Thing): Promise<string | undefined> {
	const [found] =
		typeof thing === 'number'
			? await db.select({ title: post.title }).from(post).where(eq(post.id, thing))
			: await db.select({ title: task.title }).from(task).where(eq(task.id, thing.task));
	return found?.title;
}

/** One change at a time on an epic: the second one waits for the first. */
async function lock(step: Database, id: number) {
	const [found] = await step.select().from(epic).where(eq(epic.id, id)).for('update');
	return found;
}

/** Starts an epic. Whoever does owns it until they say who. */
export async function addEpic(
	db: Database,
	by: By,
	title: string,
	now = new Date()
): Promise<number | undefined> {
	if (!can(by, 'epics')) return undefined;
	const [made] = await db
		.insert(epic)
		.values({ title, authorId: by.id, ownerId: by.id, createdAt: now })
		.returning({ id: epic.id });
	return made?.id;
}

export interface EpicText {
	title: string;
	goal: string;
	owner: string | undefined;
	release: string | undefined;
	/** The one they changed. */
	version: string;
}

/** Changes what an epic says. "changed": someone else did, meanwhile. */
export async function editEpic(
	db: Database,
	by: By,
	id: number,
	{ title, goal, owner, release, version }: EpicText,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		if (!can(by, 'epics')) return 'not-theirs';
		const found = await lock(step, id);
		if (!found) return 'gone';
		if (versionOf(found) !== version || found.closedAt) return 'changed';
		const works =
			owner &&
			(await step.$count(person, and(eq(person.id, owner), inArray(person.role, HOLDERS)))) > 0;
		// The one who owns it may not work on Aurora any more: only a new one has to.
		const ownerId = works || owner === found.ownerId ? owner : null;
		const next = { title, goal, ownerId, release: release ?? null, editedAt: now };
		await step.update(epic).set(next).where(eq(epic.id, id));
		return 'done';
	});
}

/** Says that an epic matters most, and why if they like, or takes that away. */
export async function highlightEpic(
	db: Database,
	by: By,
	id: number,
	wanted: boolean,
	why: string | undefined
): Promise<Given> {
	if (!can(by, 'epics')) return 'not-theirs';
	const done = await db
		.update(epic)
		.set({ highlighted: wanted, why: wanted ? (why ?? null) : null })
		.where(and(eq(epic.id, id), isOpen))
		.returning({ id: epic.id });
	return done.length > 0 ? 'done' : 'changed';
}

export async function setEpicLabel(
	db: Database,
	by: By,
	epicId: number,
	labelId: number,
	wanted: boolean
): Promise<boolean> {
	if (!can(by, 'epics')) return false;
	if (!wanted) {
		const isIt = and(eq(epicLabel.epicId, epicId), eq(epicLabel.labelId, labelId));
		await db.delete(epicLabel).where(isIt);
		return true;
	}
	const [both] = await db
		.select({ epicId: epic.id, labelId: label.id })
		.from(epic)
		.innerJoin(label, eq(label.id, labelId))
		.where(eq(epic.id, epicId));
	if (!both) return false;
	await db.insert(epicLabel).values(both).onConflictDoNothing();
	return true;
}

/** Puts a post or a task in an epic, takes it to another one, or out of the one it is in. */
export async function setEpic(
	db: Database,
	by: By,
	thing: Thing,
	{ from, to }: { from: number | undefined; to: number | undefined },
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		if (!can(by, 'epics')) return 'not-theirs';
		// The epic first, as when it is closed: two people never wait for each other.
		const into = to ? await lock(step, to) : undefined;
		if (to && !into) return 'gone';
		if (into?.closedAt) return 'changed';
		if (!(await lockItem(step, thing))) return 'gone';
		if ((await readEpicOf(step, thing))?.id !== from) return 'changed';
		if (from === to) return 'done';
		await step.delete(epicItem).where(isIn(thing));
		if (!to) return 'done';
		const it = typeof thing === 'number' ? { postId: thing } : { taskId: thing.task };
		await step.insert(epicItem).values({ ...it, epicId: to, createdAt: now });
		return 'done';
	});
}

async function lockItem(step: Database, thing: Thing): Promise<boolean> {
	if (typeof thing !== 'number') return !!(await lockTask(step, thing.task));
	const found = await step
		.select({ id: post.id })
		.from(post)
		.where(and(eq(post.id, thing), isShown))
		.for('update');
	return found.length > 0;
}

/**
 * Closes an epic. What is not done stays open and leaves it. `open` is how many of those they saw:
 * "changed" when there are others by now, so that nobody closes more than they were asked about.
 */
export async function closeEpic(
	db: Database,
	by: By,
	id: number,
	open: number,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		if (!can(by, 'epics')) return 'not-theirs';
		const found = await lock(step, id);
		if (!found) return 'gone';
		if (found.closedAt) return 'done';
		const left = (await readItems(step, id)).filter((item) => !item.over);
		if (left.length !== open) return 'changed';
		const [tasks, posts] = (['task', 'post'] as const).map((of) =>
			left.filter((item) => item.of === of).map((item) => item.id)
		) as [number[], number[]];
		await step
			.update(epicItem)
			.set({ leftAt: now })
			.where(
				and(
					eq(epicItem.epicId, id),
					isNull(epicItem.leftAt),
					or(inArray(epicItem.taskId, tasks), inArray(epicItem.postId, posts))
				)
			);
		await step.update(epic).set({ closedAt: now, closedBy: by.id }).where(eq(epic.id, id));
		return 'done';
	});
}

/** Opens it again. What left with it comes back, unless it is in another epic by now. */
export async function reopenEpic(db: Database, by: By, id: number): Promise<Given> {
	return db.transaction(async (step) => {
		if (!can(by, 'epics')) return 'not-theirs';
		const found = await lock(step, id);
		if (!found) return 'gone';
		if (!found.closedAt) return 'done';
		await step.execute(sql`
			update ${epicItem} as item set left_at = null
			where item.epic_id = ${id} and item.left_at is not null and not exists (
				select 1 from ${epicItem} as other
				where other.left_at is null
					and (other.task_id = item.task_id or other.post_id = item.post_id)
			)`);
		// Those that went elsewhere stay there.
		await step.delete(epicItem).where(and(eq(epicItem.epicId, id), isNotNull(epicItem.leftAt)));
		await step.update(epic).set({ closedAt: null, closedBy: null }).where(eq(epic.id, id));
		return 'done';
	});
}
