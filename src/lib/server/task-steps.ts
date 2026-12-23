import { and, desc, eq, isNull } from 'drizzle-orm';
import { canUndo } from '../progress.ts';
import type { Column } from '../tasks.ts';
import type { Database } from './db/index.ts';
import { task, taskStep } from './db/schema.ts';
import { issueFollowsTask } from './github/issues.ts';
import type { Doer } from './sign-in/sessions.ts';

// Where a task goes, one step at a time. Whoever calls it locked the task.

/** The task is in this column from now on, and its issue on GitHub goes along. Gives the step, for Undo. */
export async function addTaskStep(
	step: Database,
	by: Doer | 'GitHub',
	taskId: number,
	column: Column,
	now: Date
): Promise<number> {
	await step.update(task).set({ column }).where(eq(task.id, taskId));
	const whose = by === 'GitHub' ? { byGitHub: true } : { personId: by.id, via: by.via };
	const [added] = await step
		.insert(taskStep)
		.values({ ...whose, taskId, column, createdAt: now })
		.returning({ id: taskStep.id });
	if (!added) throw new Error('The database kept no step');
	await issueFollowsTask(step, taskId, column);
	return added.id;
}

/**
 * The newest step, within the hour, for whoever did it: the task goes back to where it was. False when
 * it is too late. The first one is where the task was made.
 */
export async function takeTaskBack(
	step: Database,
	by: { id: string },
	taskId: number,
	stepId: number,
	now: Date
): Promise<boolean> {
	const [newest, before] = await step
		.select()
		.from(taskStep)
		.where(and(eq(taskStep.taskId, taskId), isNull(taskStep.undoneAt)))
		.orderBy(desc(taskStep.id))
		.limit(2);
	if (!before || newest?.id !== stepId) return false;
	if (newest.personId !== by.id || !canUndo(newest.createdAt, now)) return false;
	await step.update(taskStep).set({ undoneAt: now }).where(eq(taskStep.id, stepId));
	await step.update(task).set({ column: before.column }).where(eq(task.id, taskId));
	await issueFollowsTask(step, taskId, before.column);
	return true;
}
