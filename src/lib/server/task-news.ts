import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { TaskNews, TaskWhat } from '../bell.ts';
import { can, rightsOf, TEAM, type Holder } from '../roles.ts';
import type { Database } from './db/index.ts';
import { person, task, taskComment, taskRead } from './db/schema.ts';
import { readChoices } from './members.ts';
import { namedAs } from './names.ts';
import { highlighted, holding } from './work.ts';

// What the bell says of tasks (docs/SPEC.md, section 10). Like the rest of it, it is read from what is
// there: a task that is let go or removed takes its news back.

/** Enough to fill the bell: a task seldom has more than a few. */
const MOST_NEWS = 200;

/** A comment that names them. Most have no "@" at all: they are left aside at once. */
const isNamed = (username: string) =>
	sql`(said.body like '%@%' and said.body ~* ${namedAs(username)})`;

/** Whose news it is. */
type Reader = Holder & { id: string; username: string };

/**
 * What was given to them, what matters most in it, what others said of what they have or wrote, and
 * where they are named, whose ever the task is.
 */
const newsFor = ({ id: me, username }: Reader) => sql`(
	select held.task_id, held.at, 'assigned' as what, null::text as why, null::text as by
	from ${holding} as held
	where held.task_id is not null and held.person_id = ${me}
		and held.given_by is distinct from ${me} and not held.already
	union all
	select marked.task_id, greatest(marked.at, held.at), 'highlighted', marked.why, null
	from ${highlighted} as marked join ${holding} as held using (task_id)
	where held.person_id = ${me} and marked.given_by is distinct from ${me}
		and (held.given_by is distinct from ${me} or marked.at > held.at)
	union all
	select said.task_id, said.created_at,
		case when ${isNamed(username)} then 'named' else 'commented' end, null, someone.username
	from ${taskComment} as said
	join ${task} as about on about.id = said.task_id
	left join ${holding} as held on held.task_id = said.task_id and held.person_id = ${me}
	left join ${person} as someone on someone.id = said.author_id
	where said.removed_at is null and said.author_id is distinct from ${me}
		and (about.author_id = ${me} or said.created_at > held.at or ${isNamed(username)})
) as news`;

const unread = sql<boolean>`news.at > greatest(${taskRead.at}, ${person.allReadAt}, '-infinity')`;

/**
 * One line for each task with news, the newest first. With `between`, only what came between two
 * moments and was not read since. Whoever does not manage tasks any more hears nothing of them.
 */
export async function readTaskNews(
	db: Database,
	who: Reader,
	between?: { after: Date; until: Date }
): Promise<TaskNews[]> {
	if (!can(who, 'tasks')) return [];
	const fresh =
		between &&
		sql`${unread} and news.at > ${between.after.toISOString()} and news.at <= ${between.until.toISOString()}`;
	const found = await db
		.select({
			id: task.id,
			title: task.title,
			at: sql`news.at`.mapWith(taskRead.at),
			what: sql<TaskWhat['what']>`news.what`,
			why: sql<string | null>`news.why`,
			by: sql<string | null>`news.by`,
			unread
		})
		.from(newsFor(who))
		.innerJoin(task, eq(task.id, sql`news.task_id`))
		.innerJoin(person, eq(person.id, who.id))
		.leftJoin(taskRead, and(eq(taskRead.taskId, task.id), eq(taskRead.personId, who.id)))
		.where(and(sql`${task.removedAt} is null`, fresh))
		.orderBy(sql`news.at desc`)
		.limit(MOST_NEWS);
	return [...Map.groupBy(found, (one) => one.id).values()].flatMap((all) => {
		const [newest] = all;
		if (!newest) return [];
		const { id, title, at, unread } = newest;
		// Once read, the newest thing is enough.
		const news = tell(unread ? all.filter((one) => one.unread) : [newest]);
		return { kind: 'task', id, title, at, unread, news };
	});
}

/** Several things on one line: the most important first, and two are enough. */
function tell(happened: { what: TaskWhat['what']; why: string | null; by: string | null }[]) {
	const last = (what: TaskWhat['what']) => happened.find((one) => one.what === what);
	const [important, named, said] = [last('highlighted'), last('named'), last('commented')];
	const news: (TaskWhat | false | undefined)[] = [
		last('assigned') && { what: 'assigned' },
		important && { what: 'highlighted', why: important.why },
		named && { what: 'named', by: named.by },
		said && {
			what: 'commented',
			by: said.by,
			count: happened.filter((one) => one.what === 'commented').length
		}
	];
	return news.filter((one) => !!one).slice(0, 2);
}

/** Who hears of a task when a comment names them, in small letters: nobody else can open it. */
export async function readTaskPeople(db: Database): Promise<ReadonlySet<string>> {
	const choices = await readChoices(db);
	const roles = TEAM.filter((role) => rightsOf(role, choices).includes('tasks'));
	const found = await db
		.select({ username: person.username })
		.from(person)
		.where(inArray(person.role, roles));
	return new Set(found.map(({ username }) => username.toLowerCase()));
}

/** Who may have such news because they are named, for local chat. The others are in chat-news.ts. */
export const toldByNames = (lately: (when: SQL) => SQL): SQL => sql`
	select said.created_at, someone.id
	from ${taskComment} as said
	join ${person} as someone on strpos(lower(said.body), '@' || lower(someone.username)) > 0
	where someone.role in ${TEAM} and ${lately(sql`said.created_at`)}`;

/** They read that task, as it was then. */
export async function markTaskRead(
	db: Database,
	personId: string,
	taskId: number,
	at: Date
): Promise<void> {
	if ((await db.$count(task, eq(task.id, taskId))) === 0) return;
	await db
		.insert(taskRead)
		.values({ taskId, personId, at })
		.onConflictDoUpdate({
			target: [taskRead.taskId, taskRead.personId],
			// A page left open since yesterday takes nothing back.
			set: { at: sql`greatest(${taskRead.at}, excluded.at)` }
		});
}
