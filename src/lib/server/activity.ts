import { desc, eq, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { LABEL_CHANGES, type ActivityRow, type Deed } from '../activity.ts';
import { ROLES, SWITCHES } from '../roles.ts';
import { SETTING_NAMES } from '../settings.ts';
import type { Database } from './db/index.ts';
import { change, decision, issue, person, post, postStep, work } from './db/schema.ts';

// The activity log. What the team does with posts is read where it is already kept, so that nothing is
// written twice; what the founders change has a table of its own, and so have the photos removed.

/** Keeps what someone changed that is not about a post. Nobody did when GitHub says it changed there. */
export async function keepChange(
	db: Database,
	by: { id: string } | undefined,
	made: Pick<typeof change.$inferInsert, 'what' | 'aboutId' | 'role' | 'name' | 'before' | 'after'>,
	now: Date
): Promise<void> {
	await db.insert(change).values({ ...made, personId: by?.id, createdAt: now });
}

const other = alias(post, 'other');
const about = alias(person, 'about');
const named = { id: post.id, kind: post.kind, title: post.title };

async function readStepsDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const found = await db
		.select({ step: postStep, post: named, who: person.username })
		.from(postStep)
		.innerJoin(post, eq(post.id, postStep.postId))
		.leftJoin(person, eq(person.id, postStep.personId))
		.where(isNull(postStep.mark))
		.orderBy(desc(postStep.createdAt), desc(postStep.id))
		.limit(rows);
	return found.map(({ step: { id, status, releasedIn, byGitHub, createdAt }, post, who }) => ({
		key: `step ${String(id)}`,
		who: byGitHub ? 'GitHub' : who,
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
		.select({ issue, post: named, who: person.username })
		.from(issue)
		.innerJoin(post, eq(post.id, issue.postId))
		.leftJoin(person, eq(person.id, issue.personId))
		.orderBy(desc(issue.createdAt))
		.limit(rows);
	return found.map(({ issue: { number, made, anyway, createdAt }, post, who }) => ({
		key: `issue ${String(post.id)}`,
		who,
		at: createdAt,
		deed: { is: 'issue', post, number, made, anyway }
	}));
}

async function readWorkDone(db: Database, rows: number): Promise<ActivityRow[]> {
	const found = await db
		.select({ work, post: named, username: about.username, who: person.username })
		.from(work)
		.innerJoin(post, eq(post.id, work.postId))
		.leftJoin(about, eq(about.id, work.aboutId))
		.leftJoin(person, eq(person.id, work.personId))
		// What came with a merge is said by the merge.
		.where(isNull(work.cameFrom))
		.orderBy(desc(work.createdAt), desc(work.id))
		.limit(rows);
	return found.map(({ work: { id, what, createdAt, undoneAt }, post, username, who }) => ({
		key: `work ${String(id)}`,
		who,
		at: createdAt,
		deed: { is: what, post, username, undone: undoneAt !== null }
	}));
}

type Changed = typeof change.$inferSelect;

/** Nothing for a role, a right or a setting that this version of the hub does not know. */
function readChange(
	{ what, role, name, before, after }: Changed,
	username: string | null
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
		return { is: 'freeze', on, until: Number.isNaN(until.getTime()) ? null : until };
	}
	if (what === 'label') {
		const did = known(LABEL_CHANGES, after);
		return did && name ? { is: 'label', name, did } : undefined;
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
	return found.flatMap(({ change: made, username, who }) => {
		const deed = readChange(made, username);
		return deed ? [{ key: `change ${String(made.id)}`, who, at: made.createdAt, deed }] : [];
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
		readWorkDone(db, rows + 1)
	]);
	const all = found.flat().sort((a, b) => b.at.getTime() - a.at.getTime());
	return { rows: all.slice(0, rows), more: all.length > rows };
}
