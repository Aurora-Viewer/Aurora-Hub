import { inArray } from 'drizzle-orm';
import type { InEnglish } from '../../ai.ts';
import { readWritten } from '../../writing/written.ts';
import { excerptOf } from '../board.ts';
import type { Database } from '../db/index.ts';
import { aiLook } from '../db/schema.ts';

// What the posts in another language say in English: look.ts. It is for the team and its developers.
// Whoever calls this makes sure of it: no page of a resident has it, not in its data either.

/** What someone wrote, as they typed it, or as the AI says it again. */
export interface Texts {
	title: string;
	body: string;
	steps: string | null;
	why: string | null;
}

/** Those of these posts that are in another language, in English. */
export async function readTranslated(db: Database, ids: number[]): Promise<Map<number, Texts>> {
	if (ids.length === 0) return new Map();
	const found = await db
		.select({
			id: aiLook.postId,
			title: aiLook.title,
			body: aiLook.body,
			steps: aiLook.steps,
			why: aiLook.why
		})
		.from(aiLook)
		.where(inArray(aiLook.postId, ids));
	return new Map(
		found.flatMap(({ id, title, body, ...more }) =>
			title && body ? [[id, { title, body, ...more }] as const] : []
		)
	);
}

/** The same, as a page shows it. */
export async function readInEnglish(db: Database, ids: number[]): Promise<Map<number, InEnglish>> {
	const found = await readTranslated(db, ids);
	return new Map(
		[...found].map(([id, { title, body, steps, why }]) => [
			id,
			{
				title,
				excerpt: excerptOf(body),
				written: readWritten(body),
				steps: readWritten(steps ?? ''),
				why: readWritten(why ?? '')
			}
		])
	);
}
