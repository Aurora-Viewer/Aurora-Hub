import { and, eq, isNotNull } from 'drizzle-orm';
import { SOURCES, type Kind, type Source } from '../../board.ts';
import type { Database } from '../db/index.ts';
import { post } from '../db/schema.ts';
import { whereIsNow } from '../moderation.ts';

/**
 * Where a post of a board before the hub is now: here, or in the one it was merged into. Nothing when
 * it never came, or when a moderator hid it.
 */
export async function findBrought(
	db: Database,
	source: Source,
	number: number
): Promise<{ id: number; kind: Kind } | undefined> {
	const [found] = await db
		.select({ id: post.id, kind: post.kind, hidden: post.hidden })
		.from(post)
		.where(and(eq(post.source, source), eq(post.sourceNumber, number)));
	if (!found) return undefined;
	const { id, kind, hidden } = found;
	if (hidden === 'merged') return whereIsNow(db, id);
	return hidden ? undefined : { id, kind };
}

/** The numbers of the posts that are here, for the page to say how many of a folder came already. */
export async function readNumbersHere(db: Database): Promise<Record<Source, number[]>> {
	const found = await db
		.select({ source: post.source, number: post.sourceNumber })
		.from(post)
		.where(isNotNull(post.source));
	const of = (source: Source) =>
		found.flatMap((one) => (one.source === source && one.number !== null ? one.number : []));
	return Object.fromEntries(SOURCES.map((one) => [one, of(one)])) as Record<Source, number[]>;
}
