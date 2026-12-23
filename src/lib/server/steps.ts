import { and, asc, desc, eq, isNotNull } from 'drizzle-orm';
import type { Board, Status } from '../board.ts';
import { canUndo, isApproved, isOver, mayMove, type Step } from '../progress.ts';
import { can } from '../roles.ts';
import { onceHeld } from '../work.ts';
import { inBoard } from './board.ts';
import type { Database } from './db/index.ts';
import { post, postStep } from './db/schema.ts';
import { isFrozen } from './freeze.ts';
import { giveIssue, issueFollows, type Given } from './github/issues.ts';
import type { Doer, Person } from './sign-in/sessions.ts';
import { readHolder } from './work.ts';

// What the team does with a post: its status, and how it goes in plain words.

/** The steps of a post, the oldest first. Who did them stays in the team. */
export async function readSteps(db: Database, postId: number, viewer?: string): Promise<Step[]> {
	const found = await db
		.select({
			id: postStep.id,
			status: postStep.status,
			releasedIn: postStep.releasedIn,
			text: postStep.text,
			mark: postStep.mark,
			at: postStep.createdAt,
			personId: postStep.personId
		})
		.from(postStep)
		.where(eq(postStep.postId, postId))
		.orderBy(asc(postStep.id));
	return found.map(({ personId, ...step }) => ({
		...step,
		mine: viewer !== undefined && personId === viewer
	}));
}

/** One change at a time on a post: the second one waits for the first. */
async function hold(step: Database, board: Board, id: number) {
	const [found] = await step
		.select({ status: post.status })
		.from(post)
		.where(inBoard(board, id))
		.for('update');
	return found;
}

export interface Move {
	/** The status they saw. Someone else may have changed it since. */
	from: Status;
	to: Status;
	/** For "released" only. */
	releasedIn?: string | undefined;
	/** For "Not planned" only. */
	why?: string | undefined;
}

/** Gives a post another status, or says why not. */
export async function moveTo(
	db: Database,
	board: Board,
	id: number,
	person: Pick<Person, 'id' | 'via' | 'rights'>,
	{ from, to, releasedIn, why }: Move,
	now = new Date()
): Promise<{ step: number } | { refused: 'gone' | 'changed' | 'not-theirs' }> {
	return db.transaction(async (step) => {
		const found = await hold(step, board, id);
		if (!found) return { refused: 'gone' };
		if (found.status !== from) return { refused: 'changed' };
		if (!mayMove(person, from, to)) return { refused: 'not-theirs' };
		const next = { status: to, releasedIn: to === 'released' ? (releasedIn ?? null) : null };
		const text = to === 'declined' ? why : null;
		const by = { personId: person.id, via: person.via };
		return addStep(step, id, { ...next, text, ...by, createdAt: now });
	});
}

/** The post has another status from now on, and its issue on GitHub goes along. */
export async function addStep(
	step: Database,
	id: number,
	made: Omit<typeof postStep.$inferInsert, 'postId' | 'status'> & { status: Status }
): Promise<{ step: number }> {
	const { status, releasedIn } = made;
	await step.update(post).set({ status, releasedIn }).where(eq(post.id, id));
	const [added] = await step
		.insert(postStep)
		.values({ ...made, postId: id })
		.returning({ id: postStep.id });
	if (!added) throw new Error('The database kept no step');
	await issueFollows(step, id, status);
	return { step: added.id };
}

/**
 * "Start fixing", "Accept idea": the team says yes, and the post has an issue on GitHub. A new one, or
 * one that was there already.
 */
export async function startWork(
	db: Database,
	board: Board,
	id: number,
	person: Pick<Person, 'id' | 'via' | 'rights'>,
	given: Given,
	now = new Date()
): Promise<
	{ started: true; step?: number } | { refused: 'gone' | 'changed' | 'not-theirs' | 'frozen' }
> {
	return db.transaction(async (step) => {
		const found = await hold(step, board, id);
		if (!found) return { refused: 'gone' };
		const { status } = found;
		if (status === 'declined') return { refused: 'changed' };
		// Whoever only links posts to GitHub does not decide about them.
		const says = can(person, 'approve-posts') && !isApproved(status);
		if (!given.number && (isOver(status) || !can(person, 'approve-posts'))) {
			return { refused: isOver(status) ? 'changed' : 'not-theirs' };
		}
		// An issue that is there already starts nothing new.
		const frozen = !given.number && (await isFrozen(step, id, now));
		const anyway = frozen && !!given.anyway && can(person, 'freeze');
		if (frozen && !anyway) return { refused: 'frozen' };
		if (!(await giveIssue(step, id, person, { ...given, anyway }, now))) {
			return { refused: 'changed' };
		}
		if (!says) return { started: true };
		// Someone who looked into it goes on with it.
		const next = (await readHolder(step, id)) ? onceHeld('planned') : 'planned';
		const made = { status: next, personId: person.id, via: person.via, createdAt: now };
		return { started: true, ...(await addStep(step, id, made)) };
	});
}

/** One or two plain sentences on how it goes. Nothing when there is no such post. */
export async function postUpdate(
	db: Database,
	board: Board,
	id: number,
	by: Doer,
	text: string,
	now = new Date()
): Promise<{ step: number } | undefined> {
	return db.transaction(async (step) => {
		if (!(await hold(step, board, id))) return undefined;
		const [added] = await step
			.insert(postStep)
			.values({ postId: id, text, personId: by.id, via: by.via, createdAt: now })
			.returning({ id: postStep.id });
		return added && { step: added.id };
	});
}

/**
 * Undo: the newest step, within the hour, for whoever did it. The post has the status of before.
 * Gives what was written, to write it better. Nothing when it is too late.
 */
export async function takeBack(
	db: Database,
	board: Board,
	id: number,
	stepId: number,
	personId: string,
	now = new Date()
): Promise<{ status: Status | null; text: string | null } | undefined> {
	return db.transaction(async (step) => {
		if (!(await hold(step, board, id))) return undefined;
		const [newest] = await step
			.select()
			.from(postStep)
			.where(eq(postStep.postId, id))
			.orderBy(desc(postStep.id))
			.limit(1);
		if (newest?.id !== stepId || newest.personId !== personId || !canUndo(newest.createdAt, now)) {
			return undefined;
		}
		await step.delete(postStep).where(eq(postStep.id, stepId));
		const { status, text } = newest;
		if (status) {
			const [before] = await step
				.select({ status: postStep.status, releasedIn: postStep.releasedIn })
				.from(postStep)
				.where(and(eq(postStep.postId, id), isNotNull(postStep.status)))
				.orderBy(desc(postStep.id))
				.limit(1);
			await step
				.update(post)
				.set({ status: before?.status ?? 'new', releasedIn: before?.releasedIn ?? null })
				.where(eq(post.id, id));
			await issueFollows(step, id, before?.status ?? 'new', newest.createdAt);
		}
		return { status, text };
	});
}
