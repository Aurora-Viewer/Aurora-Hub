import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { boardOf, type Kind, type Status } from '../board.ts';
import { typed } from '../form.ts';
import { canUndo } from '../progress.ts';
import { can } from '../roles.ts';
import { canHold, HIGHLIGHTS, HOLDS, isToDo, mayTake, onceHeld } from '../work.ts';
import { isShown } from './board.ts';
import type { Database } from './db/index.ts';
import { githubAccount, person, post, work } from './db/schema.ts';
import type { Person } from './sign-in/sessions.ts';
import { addStep, takeBack } from './steps.ts';
import { highlighted, holding, readHighlight, readHolder, readTaking } from './work.ts';

// Giving work, taking it, letting it go, and saying what matters most (docs/SPEC.md, 7.2 and 7.3).
// What ends a hold by itself is in work.ts.

/** Whoever does it. */
type By = Pick<Person, 'id' | 'role' | 'rights'>;

interface Giving {
	/** Who held it for the person who does this. Someone else may have given it since. */
	from: string | undefined;
	to: string | undefined;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Done, or why not. "changed": it is not as they saw it any more. */
export type Given = 'done' | 'gone' | 'changed' | 'not-theirs';

/** Who holds a post and who will, as a form says it: "me", the id of someone, or nobody. */
export function readGiving(form: FormData, me: string): Giving {
	const read = (field: string) => {
		const id = typed(form, field);
		return id === 'me' ? me : UUID.test(id) ? id : undefined;
	};
	return { from: read('from'), to: read('to') };
}

/** One change at a time on a post: the second one waits for the first. */
async function hold(
	step: Database,
	id: number
): Promise<{ kind: Kind; status: Status } | undefined> {
	const [found] = await step
		.select({ kind: post.kind, status: post.status })
		.from(post)
		.where(and(eq(post.id, id), isShown))
		.for('update');
	return found;
}

/** Gives a post to someone, to oneself, or to nobody. */
export async function giveTo(
	db: Database,
	by: By,
	id: number,
	{ from, to }: Giving,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		const found = await hold(step, id);
		if (!found) return 'gone';
		const holder = (await readHolder(step, id))?.id;
		const gives = can(by, 'assign');
		const lets = !to && holder === by.id;
		const takes = to === by.id && !holder && mayTake(by, await readTaking(step));
		if (!gives && !lets && !takes) return holder === from ? 'not-theirs' : 'changed';
		if (holder !== from || !isToDo(found.status)) return 'changed';
		if (holder === to) return 'done';

		const made = { postId: id, personId: by.id, createdAt: now };
		if (!to) {
			const what = lets ? 'let-go' : 'unassigned';
			await step.insert(work).values({ ...made, what, aboutId: holder });
			return 'done';
		}
		const [whom] = await step.select({ role: person.role }).from(person).where(eq(person.id, to));
		if (!whom || !canHold(whom.role)) return 'changed';
		// Someone is on it, and everyone sees it, as when its issue is assigned on GitHub: the hub assigns
		// it there too (github/issues.ts).
		const status = onceHeld(found.status);
		const came =
			status === found.status
				? undefined
				: await addStep(step, id, { status, personId: by.id, createdAt: now });
		const what = to === by.id ? 'taken' : 'assigned';
		await step.insert(work).values({ ...made, what, aboutId: to, stepId: came?.step });
		return 'done';
	});
}

/**
 * GitHub says who has the issue now, and `before` is who had it the last time. What changed there
 * comes to the post; what the team changed here meanwhile stays, and goes there. Gives the one the
 * hub follows there: the others are for GitHub alone.
 */
export async function bringHolder(
	step: Database,
	postId: number,
	before: number | null,
	there: number[],
	now: Date
): Promise<number | null> {
	if (before !== null && there.includes(before)) return before;
	const found = await hold(step, postId);
	if (!found || !isToDo(found.status)) return null;
	const holder = (await readHolder(step, postId))?.id;
	const ids = before === null ? there : [...there, before];
	const known = await step
		.select({ id: person.id, role: person.role, githubId: githubAccount.githubId })
		.from(githubAccount)
		.innerJoin(person, eq(person.id, githubAccount.personId))
		.where(inArray(githubAccount.githubId, ids));
	const had = known.find(({ githubId }) => githubId === before)?.id;
	const next = known.find(({ githubId, role }) => githubId !== before && canHold(role));
	if (holder !== had) return null;
	const made = { postId, personId: null, createdAt: now };
	if (next) {
		await step.insert(work).values({ ...made, what: 'assigned', aboutId: next.id });
		return next.githubId;
	}
	if (holder) await step.insert(work).values({ ...made, what: 'unassigned', aboutId: holder });
	return null;
}

/** Says that a post matters most, and why if they like, or takes that away. */
export async function highlight(
	db: Database,
	by: By,
	id: number,
	wanted: boolean,
	why: string | undefined,
	now = new Date()
): Promise<Given> {
	return db.transaction(async (step) => {
		if (!can(by, 'assign')) return 'not-theirs';
		const found = await hold(step, id);
		if (!found) return 'gone';
		if (!isToDo(found.status)) return 'changed';
		if (!wanted && !(await readHighlight(step, id))) return 'done';
		await step.insert(work).values({
			postId: id,
			...(wanted ? { what: 'highlighted', why } : { what: 'unhighlighted' }),
			personId: by.id,
			createdAt: now
		});
		return 'done';
	});
}

/**
 * Undo: the last thing said about who holds a post, or about how much it matters, within the hour and
 * for whoever did it. The status that came with it goes too. False when it is too late.
 */
export async function undoWork(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const [said] = await step.select().from(work).where(eq(work.id, id));
		const found = said && (await hold(step, said.postId));
		if (!found || said.cameFrom || said.personId !== by.id || !canUndo(said.createdAt, now)) {
			return false;
		}
		const family = [HOLDS, HIGHLIGHTS].find((all) => all.some((one) => one === said.what)) ?? [];
		const [last] = await step
			.select({ id: work.id })
			.from(work)
			.where(and(eq(work.postId, said.postId), inArray(work.what, family), isNull(work.undoneAt)))
			.orderBy(desc(work.id))
			.limit(1);
		if (last?.id !== id) return false;
		await step.update(work).set({ undoneAt: now }).where(eq(work.id, id));
		// It stays when something else happened to the post since.
		if (said.stepId) {
			await takeBack(step, boardOf(found.kind), said.postId, said.stepId, by.id, now);
		}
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
