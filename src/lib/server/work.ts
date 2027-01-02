import { and, asc, desc, eq, inArray, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import type { Status } from '../board.ts';
import { issueAddress } from '../github.ts';
import { UNDO_LASTS } from '../progress.ts';
import { can, rightsOf, type Role } from '../roles.ts';
import type { Column, TaskRow } from '../tasks.ts';
import {
	canHold,
	HIGHLIGHTS,
	HOLDERS,
	HOLDS,
	mayTake,
	type Highlight,
	type MyWork,
	type PostWork,
	type PostWorkRow,
	type Thing,
	type Work,
	type WorkDone,
	type Worker,
	type WorkRow
} from '../work.ts';
import { keepChange } from './activity.ts';
import { isShown, votesOf } from './board.ts';
import type { Database } from './db/index.ts';
import {
	change,
	decision,
	epic,
	issue,
	person,
	post,
	postStep,
	setting,
	task,
	taskStep,
	work
} from './db/schema.ts';
import { readChoices } from './members.ts';
import type { Person } from './sign-in/sessions.ts';
import { readTaskRows } from './tasks.ts';

// Who holds which post or task, and what matters most (docs/SPEC.md, 7.2 and 7.3). Like the news, it is
// read from what is there: nobody writes that a hold ends when its post is hidden, or when someone
// leaves the team. So what is taken back gives the work back too.

type By = Pick<Person, 'id' | 'role' | 'rights'>;

const among = (values: readonly string[]) =>
	sql`(${sql.join(
		values.map((one) => sql`${one}`),
		sql`, `
	)})`;

/** What counts today: the newest thing that was said about each one, and not taken back. */
const newest = (whats: readonly Work[]) => sql`(
	select distinct on (post_id, task_id) * from ${work}
	where undone_at is null and what in ${among(whats)}
	order by post_id, task_id, id desc
)`;

/** A post that was not hidden nor merged since, and did not get one of these statuses. */
const postLasts = (ending: readonly Status[]) => sql`
	kept.post_id in (
		select id from ${post} where hidden is null and status not in ('fixed', 'released', 'declined')
	)
	and not exists (
		select 1 from ${postStep} as step
		where step.post_id = kept.post_id and step.status in ${among(ending)}
			and step.created_at >= kept.created_at
	)
	and not exists (
		select 1 from ${decision} as gone
		where gone.post_id = kept.post_id and gone.what in ('hide', 'merge')
			and gone.undone_at is null and gone.created_at >= kept.created_at
	)`;

/** A task that is there, is not over, and was not put in one of these columns since. */
const taskLasts = (ending: readonly Column[]) => sql`
	kept.task_id in (
		select id from ${task} where removed_at is null and in_column not in ('done', 'cancelled')
	)
	and not exists (
		select 1 from ${taskStep} as step
		where step.task_id = kept.task_id and step.in_column in ${among(ending)}
			and step.undone_at is null and step.created_at >= kept.created_at
	)`;

/**
 * Who holds what: post_id or task_id, person_id, given_by, came_from, already and at. A post that is fixed, or a
 * task that is done, is held by nobody meanwhile. Someone who leaves the team holds nothing any more, even if they come back later;
 * a role that was changed by mistake, and given back within the hour, takes nothing away.
 */
export const holding = sql`(
	select kept.post_id, kept.task_id, kept.about_id as person_id, kept.person_id as given_by,
		kept.came_from, kept.already, kept.created_at as at
	from ${newest(HOLDS)} as kept join ${person} as holder on holder.id = kept.about_id
	where kept.what in ('assigned', 'taken') and holder.role in ${among(HOLDERS)}
		and (${postLasts(['declined'])} or ${taskLasts(['cancelled'])})
		and not exists (
			select 1 from ${change} as lost
			where lost.what = 'role' and lost.about_id = holder.id and lost.created_at >= kept.created_at
				and lost.after not in ${among(HOLDERS)}
				and not exists (
					select 1 from ${change} as given
					where given.what = 'role' and given.about_id = holder.id
						and given.after in ${among(HOLDERS)} and given.id > lost.id
						and given.created_at <= lost.created_at + ${`${String(UNDO_LASTS)} ms`}::interval
				)
		)
)`;

/** What is highlighted: post_id or task_id, why, given_by and at. Once it is done, it does not matter most. */
export const highlighted = sql`(
	select kept.post_id, kept.task_id, kept.why, kept.person_id as given_by, kept.created_at as at
	from ${newest(HIGHLIGHTS)} as kept
	where kept.what = 'highlighted'
		and (${postLasts(['fixed', 'released', 'declined'])} or ${taskLasts(['done', 'cancelled'])})
)`;

/** The rows of one of the two above that are about this post, or this task. */
const isAbout = (thing: Thing) =>
	typeof thing === 'number' ? sql`post_id = ${thing}` : sql`task_id = ${thing.task}`;

/** Who holds it. Of a post, everyone may know it, but not who gave it to them. */
export async function readHolder(
	db: Database,
	thing: Thing
): Promise<{ id: string; username: string } | undefined> {
	const [found] = await db
		.select({ id: person.id, username: person.username })
		.from(sql`${holding} as held`)
		.innerJoin(person, eq(person.id, sql`held.person_id`))
		.where(isAbout(thing));
	return found;
}

/** Who answers for an epic, as long as they work on Aurora. */
export async function readOwner(
	db: Database,
	epicId: number
): Promise<{ id: string; username: string } | undefined> {
	const [found] = await db
		.select({ id: person.id, username: person.username })
		.from(epic)
		.innerJoin(person, eq(person.id, epic.ownerId))
		.where(and(eq(epic.id, epicId), inArray(person.role, HOLDERS)));
	return found;
}

/** Does it matter most, and why? */
export async function readHighlight(db: Database, thing: Thing): Promise<Highlight | undefined> {
	const [found] = await db
		.select({ why: sql<string | null>`marked.why` })
		.from(sql`${highlighted} as marked`)
		.where(isAbout(thing));
	return found;
}

/** The roles that work on tasks: those that hold work, and that the founders let into the tasks. */
export async function readTaskRoles(db: Database): Promise<Role[]> {
	const choices = await readChoices(db);
	return HOLDERS.filter((role) => rightsOf(role, choices).includes('tasks'));
}

/** Those who can hold work, with how much they hold. Whoever asks is the first. */
export async function readWorkers(
	db: Database,
	me: string,
	roles: readonly Role[] = HOLDERS
): Promise<Worker[]> {
	const asks = sql<boolean>`${eq(person.id, me)}`;
	return db
		.select({
			id: person.id,
			username: person.username,
			me: asks,
			holds: sql<number>`count(held.person_id)`.mapWith(Number)
		})
		.from(person)
		.leftJoin(sql`${holding} as held`, eq(person.id, sql`held.person_id`))
		.where(inArray(person.role, roles))
		.groupBy(person.id)
		.orderBy(desc(asks), asc(person.username), asc(person.id));
}

/**
 * An agent never has the right to give work (api/tokens.ts). Whether its owner may take some is then read
 * from their role. Only for what ends with "I'll take it": with this, they could also give work.
 */
export async function asTaker<Who extends By>(db: Database, who: Who): Promise<Who> {
	if (!canHold(who.role) || can(who, 'assign')) return who;
	const gives = rightsOf(who.role, await readChoices(db)).includes('assign');
	return gives ? { ...who, rights: [...who.rights, 'assign'] } : who;
}

const SWITCH = 'take-work';

/** "Developers can take work themselves": off until someone who gives work says so. */
export async function readTaking(db: Database): Promise<boolean> {
	return (await db.$count(setting, and(eq(setting.name, SWITCH), eq(setting.value, 'yes')))) > 0;
}

export async function setTaking(
	db: Database,
	by: { id: string },
	wanted: boolean,
	now = new Date()
): Promise<void> {
	await db.transaction(async (step) => {
		if ((await readTaking(step)) === wanted) return;
		const value = (on: boolean) => (on ? 'yes' : 'no');
		const next = { value: value(wanted), updatedAt: now };
		await step
			.insert(setting)
			.values({ name: SWITCH, ...next })
			.onConflictDoUpdate({ target: setting.name, set: next });
		const made = { name: SWITCH, before: value(!wanted), after: value(wanted) };
		await keepChange(step, by, { what: 'take-work', ...made }, now);
	});
}

/** The last thing this person did with the work on it, while they can take it back. */
export async function readDone(
	db: Database,
	thing: Thing,
	me: string,
	now = new Date()
): Promise<WorkDone | undefined> {
	const [found] = await db
		.select({
			id: sql<number>`last.id`,
			what: sql<Work>`last.what`,
			username: person.username,
			at: sql`last.created_at`.mapWith(work.createdAt)
		})
		.from(
			sql`(select * from ${newest(HOLDS)} as hold union all select * from ${newest(HIGHLIGHTS)} as mark) as last`
		)
		.leftJoin(person, eq(person.id, sql`last.about_id`))
		.where(
			sql`${isAbout(thing)} and last.person_id = ${me} and last.came_from is null
				and last.created_at >= ${new Date(now.getTime() - UNDO_LASTS).toISOString()}::timestamptz`
		)
		.orderBy(sql`last.id desc`)
		.limit(1);
	return found;
}

/** What the team gets on the page of a post. */
export async function readPostWork(
	db: Database,
	postId: number,
	who: By,
	now = new Date()
): Promise<PostWork> {
	const [holder, highlight, open, workers, done] = await Promise.all([
		readHolder(db, postId),
		readHighlight(db, postId),
		readTaking(db),
		can(who, 'assign') ? readWorkers(db, who.id) : undefined,
		readDone(db, postId, who.id, now)
	]);
	return {
		holder: holder?.id,
		mine: holder?.id === who.id,
		highlight,
		mayTake: mayTake(who, open),
		workers,
		done
	};
}

/** A line, and since when it is held, which gives it its place. */
export interface Placed<Row> {
	row: Row;
	since: Date | null;
}

/** Posts of "My work": what matters most first, then by who holds it. */
async function readPostRows(db: Database, where: SQL | undefined): Promise<Placed<PostWorkRow>[]> {
	const found = await db
		.select({
			id: post.id,
			kind: post.kind,
			title: post.title,
			status: post.status,
			releasedIn: post.releasedIn,
			holder: { id: person.id, username: person.username, photo: person.photoId },
			important: sql<boolean>`marked.post_id is not null`,
			why: sql<string | null>`marked.why`,
			since: sql<Date | null>`held.at`.mapWith(work.createdAt),
			issue: { project: issue.project, number: issue.number }
		})
		.from(post)
		.leftJoin(sql`${holding} as held`, sql`held.post_id = ${post.id}`)
		.leftJoin(sql`${highlighted} as marked`, sql`marked.post_id = ${post.id}`)
		.leftJoin(person, eq(person.id, sql`held.person_id`))
		.leftJoin(issue, eq(issue.postId, post.id))
		.where(and(isShown, where))
		.orderBy(
			sql`marked.post_id is null`,
			asc(person.username),
			// What was given first, then what the most people wait for.
			sql`held.at`,
			desc(votesOf()),
			desc(post.id)
		);
	return found.map(({ holder, important, why, issue, since, ...row }) => ({
		row: {
			...row,
			holder: holder ?? undefined,
			highlight: important ? { why } : undefined,
			issue: issue?.number
				? { number: issue.number, address: issueAddress(issue.project, issue.number) }
				: undefined
		},
		since
	}));
}

/** Posts and tasks in one list, each in its own order. */
function together(posts: Placed<PostWorkRow>[], tasks: Placed<TaskRow>[]): WorkRow[] {
	/** Without a holder, an urgent task comes before the posts, and the others after them. */
	const rank = (row: WorkRow) =>
		row.kind !== 'task' ? 1 : row.priority === 'urgent' || row.priority === 'high' ? 0 : 2;
	const all: Placed<WorkRow>[] = [
		...posts,
		...tasks.map(({ row, since }) => ({ row: { ...row, kind: 'task' as const }, since }))
	];
	return all
		.sort(
			({ row: a, since }, { row: b, since: other }) =>
				Number(!a.highlight) - Number(!b.highlight) ||
				Number(!a.holder) - Number(!b.holder) ||
				(a.holder?.username ?? '').localeCompare(b.holder?.username ?? '', 'en') ||
				(since?.getTime() ?? 0) - (other?.getTime() ?? 0) ||
				rank(a) - rank(b)
		)
		.map(({ row }) => row);
}

export async function readWorkRow(db: Database, thing: Thing): Promise<WorkRow | undefined> {
	if (typeof thing === 'number') return (await readPostRows(db, eq(post.id, thing)))[0]?.row;
	const [found] = await readTaskRows(db, eq(task.id, thing.task));
	return found && { ...found.row, kind: 'task' };
}

/** Someone is on it, without saying who. */
const isBeingDone = (row: WorkRow) =>
	row.kind === 'task' ? row.column === 'doing' : row.status === 'working';

/** The page of who works, and of who gives work. `rows` is for the list that can be long. */
export async function readMyWork(db: Database, who: By, rows: number): Promise<MyWork> {
	const held = isNotNull(person.id);
	const [open, posts, tasks] = await Promise.all([
		readTaking(db),
		readPostRows(db, or(held, inArray(post.status, ['planned', 'working']))),
		// The backlog is for later: what nobody holds there is not looked for here.
		can(who, 'tasks') ? readTaskRows(db, or(held, inArray(task.column, ['todo', 'doing']))) : []
	]);
	const all = together(posts, tasks);
	const free = all.filter((row) => !row.holder);
	const picks = can(who, 'assign') || mayTake(who, open);
	return {
		mine: canHold(who.role) ? all.filter((row) => row.holder?.id === who.id) : undefined,
		// Someone may work on a post without a name on it: it is in one list only.
		team: all.filter((row) => (row.holder ? row.holder.id !== who.id : !picks && isBeingDone(row))),
		free: picks ? { rows: free.slice(0, rows), more: free.length > rows } : undefined
	};
}
