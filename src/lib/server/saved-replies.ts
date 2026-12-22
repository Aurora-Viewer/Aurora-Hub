import { asc, eq } from 'drizzle-orm';
import { LONGEST_COMMENT, readTyped } from '../board.ts';
import { LONGEST_REPLY_NAME, type SavedReply } from '../requests.ts';
import { isEmpty } from './comments.ts';
import type { Database } from './db/index.ts';
import { savedReply } from './db/schema.ts';

// The answers the team has ready (docs/SPEC.md, section 9). They are everyone's: whoever answers
// requests can add, change and remove them.

/** The name is the only order: one that comes back finds its place again. */
export async function readSavedReplies(db: Database): Promise<SavedReply[]> {
	return db
		.select({ id: savedReply.id, name: savedReply.name, text: savedReply.text })
		.from(savedReply)
		.orderBy(asc(savedReply.name), asc(savedReply.id));
}

/** What someone typed, or the first thing that is wrong with it. */
export function readReply(
	name: string,
	text: string
): Omit<SavedReply, 'id'> | { why: 'name' | 'text' | 'long' } {
	const reply = {
		name: readTyped(name.replace(/\s+/g, ' ')).slice(0, LONGEST_REPLY_NAME),
		text: readTyped(text)
	};
	if (isEmpty(reply.name)) return { why: 'name' };
	if (isEmpty(reply.text)) return { why: 'text' };
	return reply.text.length > LONGEST_COMMENT ? { why: 'long' } : reply;
}

/** Adds one, or changes this one. False when it is not there any more. */
export async function saveReply(
	db: Database,
	reply: Omit<SavedReply, 'id'>,
	id?: number
): Promise<boolean> {
	if (id === undefined) {
		await db.insert(savedReply).values(reply);
		return true;
	}
	const done = await db
		.update(savedReply)
		.set(reply)
		.where(eq(savedReply.id, id))
		.returning({ id: savedReply.id });
	return done.length > 0;
}

/** Gives what was removed, for Undo to add it again. */
export async function removeReply(
	db: Database,
	id: number
): Promise<Omit<SavedReply, 'id'> | undefined> {
	const [gone] = await db
		.delete(savedReply)
		.where(eq(savedReply.id, id))
		.returning({ name: savedReply.name, text: savedReply.text });
	return gone;
}
