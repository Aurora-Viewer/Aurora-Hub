import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { BLOG_CHANGES, IMPORTED, LABEL_CHANGES, type ActivityRow, type Deed } from '../activity.ts';
import { ROLES, SWITCHES } from '../roles.ts';
import { SETTING_NAMES } from '../settings.ts';
import { readBlocksDone } from './blocks.ts';
import type { Database } from './db/index.ts';
import {
	blogPost,
	change,
	crash,
	crashDecision,
	decision,
	epic,
	issue,
	person,
	post,
	postStep,
	task,
	taskStep,
	test,
	work
} from './db/schema.ts';
import type { Doer } from './sign-in/sessions.ts';

// The activity log. What the team does with posts is read where it is already kept, so that nothing is
// written twice; what the founders change has a table of its own, and so have the photos removed.

/** Keeps what someone changed that is not about a post. Nobody did when GitHub or the calendar
 * says so. */
export async function keepChange(
	db: Database,
	by: Doer | undefined,
	made: Pick<typeof change.$inferInsert, 'what' | 'aboutId' | 'role' | 'name' | 'before' | 'after'>,
	now: Date
): Promise<void> {
	await db.insert(change).values({ ...made, personId: by?.id, via: by?.via, createdAt: now });
}

const other = alias(post, 'other');
const about = alias(person, 'about');
const named = { id: post.id, kind: post.kind, title: post.title };
const taskNamed = { id: task.id, title: task.title, removedAt: task.removedAt };
const nameTask = ({
	removedAt,
	...one
}: {
	id: number;
	title: string;
	removedAt: Date | null;
}) => ({
	...one,
	removed: removedAt !== null
});

/** Nobody did what came with the import: one line says it for all of it. */
const isNotBrought = (by: typeof postStep.personId | typeof issue.personId, more?: SQL) =>
	or(isNull(post.source), isNotNull(by), more);

async function readStepsDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const found = await db
		.select({ step: postStep, post: named, who: person.username })
		.from(postStep)
		.innerJoin(post, eq(post.id, postStep.postId))
		.leftJoin(person, eq(person.id, postStep.personId))
		.where(and(isNull(postStep.mark), isNotBrought(postStep.personId, eq(postStep.byGitHub, true))))
		.orderBy(desc(postStep.createdAt), desc(postStep.id))
		.limit(rows);
	return found.map(({ step: { id, status, releasedIn, byGitHub, via, createdAt }, post, who }) => ({
		key: `step ${String(id)}`,
		who: byGitHub ? 'GitHub' : who,
		via,
		at: createdAt,
		deed: status ? { is: 'status', status, releasedIn, post } : { is: 'update', post }
	}));
}

async function readDecisions(db: Database, rows: number): Promise<ActivityRow[]> {
	const found = await db
		.select({
			decision,
			post: named,
			other: { id: other.id, kind: other.kind, title: other.title },
			who: person.username
		})
		.from(decision)
		.innerJoin(post, eq(post.id, decision.postId))
		.leftJoin(other, eq(other.id, decision.otherId))
		.leftJoin(person, eq(person.id, decision.personId))
		.orderBy(desc(decision.createdAt), desc(decision.id))
		.limit(rows);
	return found.flatMap(({ decision: { id, what, createdAt, undoneAt }, post, other, who }) => {
		const row = { key: `decision ${String(id)}`, who, at: createdAt };
		const about = { post, undone: undoneAt !== null };
		if (what !== 'merge' && what !== 'separate') return { ...row, deed: { is: what, ...about } };
		return other ? { ...row, deed: { is: what, ...about, other } } : [];
	});
}

async function readIssues(db: Database, rows: number): Promise<ActivityRow[]> {
	const found = await db
		.select({
			issue,
			post: named,
			task: taskNamed,
			epic: { id: epic.id, title: epic.title },
			who: person.username
		})
		.from(issue)
		.leftJoin(post, eq(post.id, issue.postId))
		.leftJoin(task, eq(task.id, issue.taskId))
		.leftJoin(epic, eq(epic.id, issue.epicId))
		.leftJoin(person, eq(person.id, issue.personId))
		.where(isNotBrought(issue.personId))
		.orderBy(desc(issue.createdAt))
		.limit(rows);
	return found.flatMap(({ issue: one, post, task, epic, who }) => {
		const { id, number, made, anyway, via, createdAt } = one;
		const it = post ? { post } : task ? { task: nameTask(task) } : epic && { epic };
		if (!it) return [];
		const deed = { is: 'issue' as const, number, made, anyway, ...it };
		return { key: `issue ${String(id)}`, who, via, at: createdAt, deed };
	});
}

async function readWorkDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const found = await db
		.select({ work, post: named, task: taskNamed, username: about.username, who: person.username })
		.from(work)
		.leftJoin(post, eq(post.id, work.postId))
		.leftJoin(task, eq(task.id, work.taskId))
		.leftJoin(about, eq(about.id, work.aboutId))
		.leftJoin(person, eq(person.id, work.personId))
		// What came with a merge is said by the merge. What was so already is nothing that happened.
		.where(and(isNull(work.cameFrom), eq(work.already, false)))
		.orderBy(desc(work.createdAt), desc(work.id))
		.limit(rows);
	return found.flatMap(({ work: one, post, task, username, who }) => {
		const { id, what, byGitHub, via, createdAt, undoneAt } = one;
		const it = post ? { post } : task && { task: nameTask(task) };
		if (!it) return [];
		const deed = { is: what, username, undone: undoneAt !== null, ...it };
		const key = `work ${String(id)}`;
		return { key, who: byGitHub ? 'GitHub' : who, via, at: createdAt, deed };
	});
}

/** The tasks written, the ones removed, and those that are over. */
async function readTasksDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const [made, removed, moved] = await Promise.all([
		db
			.select({ task: taskNamed, at: task.createdAt, who: person.username, via: task.via })
			.from(task)
			.leftJoin(person, eq(person.id, task.authorId))
			.orderBy(desc(task.createdAt), desc(task.id))
			.limit(rows),
		db
			.select({ task: taskNamed, at: task.removedAt, who: person.username, via: sql<null>`null` })
			.from(task)
			.leftJoin(person, eq(person.id, task.removedBy))
			.where(isNotNull(task.removedAt))
			.orderBy(desc(task.removedAt), desc(task.id))
			.limit(rows),
		db
			.select({ step: taskStep, task: taskNamed, who: person.username })
			.from(taskStep)
			.innerJoin(task, eq(task.id, taskStep.taskId))
			.leftJoin(person, eq(person.id, taskStep.personId))
			.where(inArray(taskStep.column, ['done', 'cancelled']))
			.orderBy(desc(taskStep.createdAt), desc(taskStep.id))
			.limit(rows)
	]);
	const about = (
		is: 'task-made' | 'task-removed',
		all: (typeof made | typeof removed)[number][]
	): ActivityRow[] =>
		all.flatMap(({ task, at, who, via }) => {
			const key = `${is} ${String(task.id)}`;
			return at ? { key, who, via, at, deed: { is, task: nameTask(task) } } : [];
		});
	return [
		...about('task-made', made),
		...about('task-removed', removed),
		...moved.map(({ step: one, task, who }): ActivityRow => {
			const deed = { column: one.column, task: nameTask(task), undone: one.undoneAt !== null };
			return {
				key: `task-step ${String(one.id)}`,
				who: one.byGitHub ? 'GitHub' : who,
				via: one.via,
				at: one.createdAt,
				deed: { is: 'task-moved', ...deed }
			};
		})
	];
}

/** The epics started, and those that are closed. */
async function readEpicsDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const select = (is: 'epic-made' | 'epic-closed') => {
		const [at, by] =
			is === 'epic-made' ? [epic.createdAt, epic.authorId] : [epic.closedAt, epic.closedBy];
		return db
			.select({ epic: { id: epic.id, title: epic.title }, at, who: person.username })
			.from(epic)
			.leftJoin(person, eq(person.id, by))
			.where(isNotNull(at))
			.orderBy(desc(at), desc(epic.id))
			.limit(rows)
			.then((found) =>
				found.flatMap(({ epic, at, who }): ActivityRow[] =>
					at ? [{ key: `${is} ${String(epic.id)}`, who, at, deed: { is, epic } }] : []
				)
			);
	};
	return (await Promise.all([select('epic-made'), select('epic-closed')])).flat();
}

async function readCrashDecisions(db: Database, rows: number): Promise<ActivityRow[]> {
	const title = sql<string | null>`(
		select text from ${crashDecision} as named
		where named.crash_id = ${crash.id} and named.what = 'named' and named.undone_at is null
		order by named.id desc limit 1
	)`;
	const found = await db
		.select({ made: crashDecision, crash, title, who: person.username })
		.from(crashDecision)
		.innerJoin(crash, eq(crash.id, crashDecision.crashId))
		.leftJoin(person, eq(person.id, crashDecision.personId))
		.orderBy(desc(crashDecision.createdAt), desc(crashDecision.id))
		.where(ne(crashDecision.what, 'back'))
		.limit(rows);
	return found.flatMap(({ made, crash: { id, kind, place, aiTitle }, title, who }) => {
		const { what, text, postId: problem, undoneAt } = made;
		if (what === 'back') return [];
		const named = { id, kind, place, title: title ?? aiTitle, byAi: title === null && !!aiTitle };
		const deed: Deed = {
			is: 'crash',
			what,
			crash: named,
			text,
			problem,
			undone: undoneAt !== null
		};
		return { key: `crash ${String(made.id)}`, who, via: made.via, at: made.createdAt, deed };
	});
}

/** The tests written, those that are closed, and those that were removed. */
async function readTestsDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const select = (is: 'test-made' | 'test-closed' | 'test-removed') => {
		const [at, by] = {
			'test-made': [test.createdAt, test.authorId],
			'test-closed': [test.closedAt, test.closedBy],
			'test-removed': [test.removedAt, test.removedBy]
		}[is] as [typeof test.closedAt, typeof test.closedBy];
		const named = { id: test.id, title: test.title, removedAt: test.removedAt };
		return db
			.select({ test: named, at, who: person.username })
			.from(test)
			.leftJoin(person, eq(person.id, by))
			.where(isNotNull(at))
			.orderBy(desc(at), desc(test.id))
			.limit(rows)
			.then((found) =>
				found.flatMap(({ test, at, who }): ActivityRow[] =>
					at
						? [{ key: `${is} ${String(test.id)}`, who, at, deed: { is, test: nameTask(test) } }]
						: []
				)
			);
	};
	const all = [select('test-made'), select('test-closed'), select('test-removed')];
	return (await Promise.all(all)).flat();
}

type Changed = typeof change.$inferSelect;

/** Nothing for a role, a right or a setting that this version of the hub does not know. */
function readChange(
	{ what, role, name, before, after }: Changed,
	username: string | null,
	/** The posts of the blog that are there. */
	blog: number[]
): Deed | undefined {
	const known = <T extends string>(all: readonly T[], one: string | null) =>
		all.find((each) => each === one);
	if (what === 'role') {
		const [was, is] = [known(ROLES, before), known(ROLES, after)];
		return was && is && { is: 'role', username, before: was, after: is };
	}
	if (what === 'photo') return { is: 'photo', username };
	if (what === 'feed') {
		const removed = known(['post', 'comment'], name);
		return removed && { is: 'feed', what: removed, username, undone: after === 'back' };
	}
	if (what === 'right') {
		const right = known(Object.values(SWITCHES).flat(), name);
		return right && role ? { is: 'right', role, right, has: after === 'yes' } : undefined;
	}
	if (what === 'github') {
		return { is: 'github', project: after || before, connected: after !== '' };
	}
	if (what === 'ai') return { is: 'ai', connected: after !== '' };
	if (what === 'take-work') return { is: 'take-work', on: after === 'yes' };
	if (what === 'freeze') {
		const until = new Date(after);
		const on = after !== 'off';
		const day = Number.isNaN(until.getTime()) ? null : until;
		return { is: 'freeze', on, until: day, byItself: name === 'itself' };
	}
	if (what === 'freeze-every-week') return { is: what, on: after === 'yes' };
	if (what === 'label') {
		const did = known(LABEL_CHANGES, after);
		return did && name ? { is: 'label', name, did } : undefined;
	}
	if (what === 'release') {
		const read = (one: string) => (one ? new Date(one) : null);
		return { is: 'release', before: read(before), after: read(after), many: name === 'many' };
	}
	if (what === 'blog') {
		const undone = after === 'back';
		const did = undone ? 'deleted' : known(BLOG_CHANGES, after);
		const id = Number(before);
		const deleted = !blog.includes(id);
		return did && { is: 'blog', did, title: name ?? '', id, deleted, undone };
	}
	if (what === 'archive') {
		return { is: 'archive', number: Number(before), title: name ?? '', undone: after === 'back' };
	}
	if (what === 'import') {
		const did = known(IMPORTED, name);
		return did && { is: 'import', did, count: Number(after), changed: Number(before) };
	}
	const setting = known(SETTING_NAMES, name);
	return setting && { is: 'setting', name: setting, before: Number(before), after: Number(after) };
}

async function readChanges(db: Database, rows: number): Promise<ActivityRow[]> {
	const found = await db
		.select({ change, username: about.username, who: person.username })
		.from(change)
		.leftJoin(about, eq(about.id, change.aboutId))
		.leftJoin(person, eq(person.id, change.personId))
		.orderBy(desc(change.createdAt), desc(change.id))
		.limit(rows);
	const ids = found.flatMap(({ change: { what, before } }) =>
		what === 'blog' ? Number(before) : []
	);
	const blog = ids.length
		? await db
				.select({ id: blogPost.id })
				.from(blogPost)
				.where(and(inArray(blogPost.id, ids), isNull(blogPost.removedAt)))
		: [];
	return found.flatMap(({ change: made, username, who }) => {
		const deed = readChange(
			made,
			username,
			blog.map(({ id }) => id)
		);
		const { id, via, createdAt: at } = made;
		return deed ? [{ key: `change ${String(id)}`, who, via, at, deed }] : [];
	});
}

/** What the team did, the newest first. */
export async function readActivity(
	db: Database,
	rows: number
): Promise<{ rows: ActivityRow[]; more: boolean }> {
	// The newest of all are among the newest of each.
	const found = await Promise.all([
		readStepsDone(db, rows + 1),
		readDecisions(db, rows + 1),
		readChanges(db, rows + 1),
		readIssues(db, rows + 1),
		readWorkDone(db, rows + 1),
		readTasksDone(db, rows + 1),
		readEpicsDone(db, rows + 1),
		readCrashDecisions(db, rows + 1),
		readTestsDone(db, rows + 1),
		readBlocksDone(db, rows + 1)
	]);
	const all = found.flat().sort((a, b) => b.at.getTime() - a.at.getTime());
	return { rows: all.slice(0, rows), more: all.length > rows };
}
