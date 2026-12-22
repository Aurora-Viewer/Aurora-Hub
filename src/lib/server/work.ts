import { and, asc, desc, eq, inArray, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import type { Status } from '../board.ts';
import { UNDO_LASTS } from '../progress.ts';
import { can } from '../roles.ts';
import {
	canHold,
	HIGHLIGHTS,
	HOLDERS,
	HOLDS,
	mayTake,
	type Highlight,
	type MyWork,
	type PostWork,
	type Work,
	type WorkDone,
	type Worker,
	type WorkRow
} from '../work.ts';
import { keepChange } from './activity.ts';
import { isShown } from './board.ts';
import type { Database } from './db/index.ts';
import {
	change,
	decision,
	issue,
	person,
	post,
	postStep,
	setting,
	vote,
	work
} from './db/schema.ts';
import { issueAddress } from './github/issues.ts';
import type { Person } from './sign-in/sessions.ts';

// Who holds which post, and what matters most (docs/SPEC.md, 7.2 and 7.3). Like the news, it is read
// from what is there: nobody writes that a hold ends when its post is hidden, or when someone leaves
// the team. So what is taken back gives the work back too.

type By = Pick<Person, 'id' | 'role' | 'rights'>;

const among = (values: readonly string[]) =>
	sql`(${sql.join(
		values.map((one) => sql`${one}`),
		sql`, `
	)})`;

/** What counts today: the newest thing that was said about each post, and not taken back. */
const newest = (whats: readonly Work[]) => sql`(
	select distinct on (post_id) * from ${work}
	where undone_at is null and what in ${among(whats)}
	order by post_id, id desc
)`;

/** Nothing ended it since: the post was not hidden nor merged, and did not get one of these statuses. */
const lasts = (ending: readonly Status[]) => sql`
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

/**
 * Who holds what: post_id, person_id, given_by, came_from and at. A post that is fixed is held by
 * nobody meanwhile. Someone who leaves the team holds nothing any more, even if they come back later;
 * a role that was changed by mistake, and given back within the hour, takes nothing away.
 */
export const holding = sql`(
	select kept.post_id, kept.about_id as person_id, kept.person_id as given_by, kept.came_from,
		kept.created_at as at
	from ${newest(HOLDS)} as kept join ${person} as holder on holder.id = kept.about_id
	where kept.what in ('assigned', 'taken') and holder.role in ${among(HOLDERS)}
		and ${lasts(['declined'])}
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

/** What is highlighted: post_id, why, given_by and at. Once it is fixed, it does not matter most. */
export const highlighted = sql`(
	select kept.post_id, kept.why, kept.person_id as given_by, kept.created_at as at
	from ${newest(HIGHLIGHTS)} as kept
	where kept.what = 'highlighted' and ${lasts(['fixed', 'released', 'declined'])}
)`;

/** Who holds a post. Everyone may know it, but not who gave it to them. */
export async function readHolder(
	db: Database,
	postId: number
): Promise<{ id: string; username: string } | undefined> {
	const [found] = await db
		.select({ id: person.id, username: person.username })
		.from(sql`${holding} as held`)
		.innerJoin(person, eq(person.id, sql`held.person_id`))
		.where(sql`held.post_id = ${postId}`);
	return found;
}

/** Does it matter most, and why? */
export async function readHighlight(db: Database, postId: number): Promise<Highlight | undefined> {
	const [found] = await db
		.select({ why: sql<string | null>`marked.why` })
		.from(sql`${highlighted} as marked`)
		.where(sql`marked.post_id = ${postId}`);
	return found;
}

/** Those who can hold work, with how much they hold. Whoever asks is the first. */
export async function readWorkers(db: Database, me: string): Promise<Worker[]> {
	const asks = sql<boolean>`${eq(person.id, me)}`;
	return db
		.select({
			id: person.id,
			username: person.username,
			me: asks,
			holds: sql<number>`count(held.post_id)`.mapWith(Number)
		})
		.from(person)
		.leftJoin(sql`${holding} as held`, eq(person.id, sql`held.person_id`))
		.where(inArray(person.role, HOLDERS))
		.groupBy(person.id)
		.orderBy(desc(asks), asc(person.username), asc(person.id));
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

/** The last thing this person did with the work on a post, while they can take it back. */
export async function readDone(
	db: Database,
	postId: number,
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
			sql`last.post_id = ${postId} and last.person_id = ${me} and last.came_from is null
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

/** Lines of "My work": what matters most first, then by who holds it. */
async function readRows(db: Database, where: SQL | undefined): Promise<WorkRow[]> {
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
			desc(db.$count(vote, eq(vote.postId, post.id))),
			desc(post.id)
		);
	return found.map(({ holder, important, why, issue, ...row }) => ({
		...row,
		holder: holder ?? undefined,
		highlight: important ? { why } : undefined,
		issue: issue?.number
			? { number: issue.number, address: issueAddress(issue.project, issue.number) }
			: undefined
	}));
}

export async function readWorkRow(db: Database, postId: number): Promise<WorkRow | undefined> {
	return (await readRows(db, eq(post.id, postId)))[0];
}

/** The page of who works, and of who gives work. `rows` is for the list that can be long. */
export async function readMyWork(db: Database, who: By, rows: number): Promise<MyWork> {
	const [open, all] = await Promise.all([
		readTaking(db),
		readRows(db, or(isNotNull(person.id), inArray(post.status, ['planned', 'working'])))
	]);
	const free = all.filter((row) => !row.holder);
	const picks = can(who, 'assign') || mayTake(who, open);
	return {
		mine: canHold(who.role) ? all.filter((row) => row.holder?.id === who.id) : undefined,
		// Someone may work on a post without a name on it: it is in one list only.
		team: all.filter((row) =>
			row.holder ? row.holder.id !== who.id : !picks && row.status === 'working'
		),
		free: picks ? { rows: free.slice(0, rows), more: free.length > rows } : undefined
	};
}
