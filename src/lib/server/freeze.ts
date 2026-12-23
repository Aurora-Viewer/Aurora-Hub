import { and, asc, eq, exists } from 'drizzle-orm';
import { readFreezeUntil, writeFreeze, type Freeze } from '../labels.ts';
import { keepChange } from './activity.ts';
import type { Database } from './db/index.ts';
import { issue, label, postLabel, setting } from './db/schema.ts';

// The bugfix freeze (docs/SPEC.md, section 7.5): while it lasts, only some posts get an issue on GitHub.

const NAME = 'freeze';
/** In the log, when nobody did it. */
const ITSELF = 'itself';

async function readKept(db: Database): Promise<string> {
	const [kept] = await db
		.select({ value: setting.value })
		.from(setting)
		.where(eq(setting.name, NAME));
	return kept?.value ?? 'off';
}

/** The freeze of today. It ends by itself. */
export async function readFreeze(db: Database, now = new Date()): Promise<Freeze | undefined> {
	const on = readFreezeUntil(await readKept(db), now);
	if (!on) return undefined;
	const allowed = await db
		.select({ name: label.name })
		.from(label)
		.where(eq(label.inFreeze, true))
		.orderBy(asc(label.id));
	return { ...on, labels: allowed.map(({ name }) => name) };
}

/** Turns it on or off, and gives how it was. Nobody does when it starts by itself. */
export async function setFreeze(
	db: Database,
	by: { id: string } | undefined,
	freeze: Pick<Freeze, 'until'> | undefined,
	now = new Date()
): Promise<string> {
	return db.transaction(async (step) => {
		const before = writeFreeze(readFreezeUntil(await readKept(step), now));
		const after = writeFreeze(freeze);
		if (before === after) return before;
		const next = { value: after, updatedAt: now };
		await step
			.insert(setting)
			.values({ name: NAME, ...next })
			.onConflictDoUpdate({ target: setting.name, set: next });
		const name = by ? null : ITSELF;
		await keepChange(step, by, { what: 'freeze', name, before, after }, now);
		return before;
	});
}

/** The log says once that a freeze reached its end, at that moment. */
export async function endOver(db: Database, now = new Date()): Promise<boolean> {
	return db.transaction(async (step) => {
		const before = await readKept(step);
		if (before === 'off' || readFreezeUntil(before, now)) return false;
		const ended = await step
			.update(setting)
			.set({ value: 'off', updatedAt: now })
			.where(and(eq(setting.name, NAME), eq(setting.value, before)))
			.returning({ name: setting.name });
		if (ended.length === 0) return false;
		const made = { what: 'freeze', name: ITSELF, before, after: 'off' } as const;
		await keepChange(step, undefined, made, new Date(before));
		return true;
	});
}

/** The freeze keeps this post from its first issue. One that has an issue already goes on. */
export async function isFrozen(db: Database, postId: number, now = new Date()): Promise<boolean> {
	if (!(await readFreeze(db, now))) return false;
	const [[labelled], [had]] = await Promise.all([
		db
			.select({ id: label.id })
			.from(label)
			.where(
				and(
					eq(label.inFreeze, true),
					exists(
						db
							.select({ id: postLabel.postId })
							.from(postLabel)
							.where(and(eq(postLabel.labelId, label.id), eq(postLabel.postId, postId)))
					)
				)
			)
			.limit(1),
		db.select({ number: issue.number }).from(issue).where(eq(issue.postId, postId))
	]);
	return !labelled && !had?.number;
}
