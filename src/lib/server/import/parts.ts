import { and, desc, eq, gt } from 'drizzle-orm';
import type { Imported } from '../../activity.ts';
import { keepChange } from '../activity.ts';
import type { Database } from '../db/index.ts';
import { change, setting } from '../db/schema.ts';

// What every part of an import shares: when it may be, and its line in the activity log.

/** A part that comes later than that after the one before is another import. */
const SAME_IMPORT = 60 * 60 * 1000;

/**
 * Only while the hub is in maintenance, which cannot end before this part does. Two parts that come at
 * the same time, from two pages, go one after the other. Nothing on an open hub.
 */
export async function whileClosed<Done>(
	db: Database,
	make: (step: Database) => Promise<Done>
): Promise<Done | undefined> {
	return db.transaction(async (step) => {
		const [maintenance] = await step
			.select({ value: setting.value })
			.from(setting)
			.where(eq(setting.name, 'read-only'))
			.for('update');
		return maintenance?.value === '1' ? make(step) : undefined;
	});
}

/** One line for a whole import, which counts its parts as they come. */
export async function keepCount(
	step: Database,
	by: { id: string },
	did: Imported,
	{ count, changed = 0 }: { count: number; changed?: number },
	now: Date
): Promise<void> {
	if (count + changed === 0) return;
	const [last] = await step
		.select()
		.from(change)
		.where(
			and(
				eq(change.what, 'import'),
				eq(change.personId, by.id),
				gt(change.createdAt, new Date(now.getTime() - SAME_IMPORT))
			)
		)
		.orderBy(desc(change.id))
		.limit(1);
	if (last?.name !== did) {
		const made = { name: did, before: String(changed), after: String(count) };
		await keepChange(step, by, { what: 'import', ...made }, now);
		return;
	}
	await step
		.update(change)
		.set({
			before: String(Number(last.before) + changed),
			after: String(Number(last.after) + count),
			createdAt: now
		})
		.where(eq(change.id, last.id));
}
