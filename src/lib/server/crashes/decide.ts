import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { OUTCOMES, type CrashDecision, type CrashState, type OpenCrash } from '../../crashes.ts';
import { canUndo, UNDO_LASTS } from '../../progress.ts';
import type { Database } from '../db/index.ts';
import { crash, crashDecision, post } from '../db/schema.ts';
import { findAbout } from '../feed.ts';
import type { Doer } from '../sign-in/sessions.ts';

// What someone decided about a group of crashes. Like the work on a post, what counts is the newest
// thing that was said and not taken back, so Undo brings back the one before. The page has checked that
// whoever decides may do it.

/** Those that take the place of each other: a title of a title, a problem of a problem. */
const beside = (what: CrashDecision): CrashDecision[] =>
	what === 'named' || what === 'linked' ? [what] : [...OUTCOMES];

/** What counts today for each group. */
export const newest = (whats: readonly CrashDecision[]): SQL => sql`(
	select distinct on (crash_id) * from ${crashDecision}
	where undone_at is null and what in (${sql.join(
		whats.map((one) => sql`${one}`),
		sql`, `
	)})
	order by crash_id, id desc
)`;

export function asState(what: string | null, version: string | null): CrashState {
	if ((what === 'fixed' || what === 'back') && version) return { is: what, version };
	return { is: what === 'driver' ? 'driver' : 'open' };
}

const readLast = async (db: Database, crashId: number, what: CrashDecision) => {
	const [last] = await db
		.select()
		.from(crashDecision)
		.where(
			and(
				eq(crashDecision.crashId, crashId),
				inArray(crashDecision.what, beside(what)),
				isNull(crashDecision.undoneAt)
			)
		)
		.orderBy(desc(crashDecision.id))
		.limit(1);
	return last;
};

/** Where a group stands. */
export async function readState(db: Database, crashId: number): Promise<CrashState> {
	const last = await readLast(db, crashId, 'open');
	return asState(last?.what ?? null, last?.text ?? null);
}

/** What someone says about a group. Only the hub says that a crash is back. */
export type Decided =
	| { what: 'named'; text: string }
	/** None when it is about no problem any more. */
	| { what: 'linked'; postId: number | null }
	/** The version that has the fix. */
	| { what: 'fixed'; text: string }
	| { what: 'driver' | 'open' };

/** The problem that was typed, by its number or its address. An idea is none. */
export async function findProblem(db: Database, text: string): Promise<number | undefined> {
	const id = await findAbout(db, text);
	if (id === undefined) return undefined;
	const found = await db.$count(post, and(eq(post.id, id), eq(post.kind, 'problem')));
	return found > 0 ? id : undefined;
}

/** One at a time for a group. False when there is no such group. */
async function hold(step: Database, crashId: number): Promise<boolean> {
	const found = await step
		.select({ id: crash.id })
		.from(crash)
		.where(eq(crash.id, crashId))
		.for('update');
	return found.length > 0;
}

/** Keeps a decision. The same one again changes nothing. False when the group is not there. */
export async function decideCrash(
	db: Database,
	by: Doer,
	crashId: number,
	decided: Decided,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		if (!(await hold(step, crashId))) return false;
		const last = await readLast(step, crashId, decided.what);
		const { what } = decided;
		const text = 'text' in decided ? decided.text : null;
		const postId = 'postId' in decided ? decided.postId : null;
		const same = last
			? last.what === what && last.text === text && last.postId === postId
			: what === 'open' || (what === 'linked' && postId === null);
		if (!same) {
			const made = { crashId, what, text, postId, personId: by.id, via: by.via, createdAt: now };
			await step.insert(crashDecision).values(made);
		}
		return true;
	});
}

/** The last thing this person decided about a group, while they can take it back. */
export async function readUndo(
	db: Database,
	crashId: number,
	me: string,
	now: Date
): Promise<OpenCrash['undo']> {
	const since = new Date(now.getTime() - UNDO_LASTS).toISOString();
	const [found] = await db
		.select({ id: sql<number>`last.id`, what: sql<CrashDecision>`last.what` })
		.from(
			sql`(
				select * from ${newest(['named'])} as title
				union all select * from ${newest(['linked'])} as link
				union all select * from ${newest(OUTCOMES)} as outcome
			) as last`
		)
		.where(
			sql`last.crash_id = ${crashId} and last.person_id = ${me} and last.created_at >= ${since}::timestamptz`
		)
		.orderBy(sql`last.id desc`)
		.limit(1);
	return found;
}

/** Undo. "late" when an hour went by, or when something else was decided since. */
export async function undoCrashDecision(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<'done' | 'late'> {
	return db.transaction(async (step) => {
		const [asked] = await step.select().from(crashDecision).where(eq(crashDecision.id, id));
		if (!asked || !(await hold(step, asked.crashId))) return 'late';
		const last = await readLast(step, asked.crashId, asked.what);
		if (last?.id !== id || last.personId !== by.id || !canUndo(last.createdAt, now)) return 'late';
		await step.update(crashDecision).set({ undoneAt: now }).where(eq(crashDecision.id, id));
		return 'done';
	});
}
