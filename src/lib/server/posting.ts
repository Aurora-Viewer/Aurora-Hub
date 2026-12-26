import { and, eq } from 'drizzle-orm';
import {
	isCorrectable,
	kindOf,
	LONGEST_BODY,
	LONGEST_MORE,
	readTyped,
	type Board,
	type Kind,
	type PictureRow,
	type SimilarPost
} from '../board.ts';
import { typed } from '../form.ts';
import type { Messages } from '../i18n/en.ts';
import { readViewer } from '../viewer.ts';
import { keepSame, type Same } from './ai/same.ts';
import { setVote } from './board.ts';
import { addComment, isEmpty } from './comments.ts';
import type { Database } from './db/index.ts';
import { aiLook, lookAlike, picture, post, vote } from './db/schema.ts';
import {
	changePictures,
	readPictureRows,
	savePictures,
	type ReadyPicture,
	type SentPictures
} from './pictures.ts';
import { outdateReports } from './reports.ts';
import { findSimilar } from './similar.ts';
import { wordsToKeep } from './words.ts';

/** What someone writes in the second step of posting. */
export interface Details {
	/** What happened, or the idea. */
	body: string;
	steps: string;
	viewer: string;
	why: string;
}

/** The details of a form, or the field that is wrong and why. */
export function readDetails(
	form: FormData,
	kind: Kind
): Details | { field: 'body' | 'steps' | 'why'; why: 'empty' | 'long' } {
	const field = (name: string) => readTyped(typed(form, name));
	const problem = kind === 'problem';
	const details = {
		body: field('body'),
		steps: problem ? field('steps') : '',
		viewer: problem ? readViewer(typed(form, 'viewer')) : '',
		why: problem ? '' : field('why')
	};
	if (isEmpty(details.body)) return { field: 'body', why: 'empty' };
	if (details.body.length > LONGEST_BODY) return { field: 'body', why: 'long' };
	if (details.steps.length > LONGEST_MORE) return { field: 'steps', why: 'long' };
	if (details.why.length > LONGEST_MORE) return { field: 'why', why: 'long' };
	return details;
}

/** Everything they wrote, for the last look at what is already there. */
export const everything = ({ body, steps, why }: Details): string =>
	[body, steps, why].filter(Boolean).join('\n\n');

/**
 * Posts it, and counts its author's own vote. Gives its number. One that is held waits for a
 * moderator first: moderation.ts.
 */
export async function addPost(
	db: Database,
	authorId: string,
	{ kind, title, body, steps, viewer, why }: Details & { kind: Kind; title: string },
	pictures: ReadyPicture[],
	{ held = false, same }: { held?: boolean; same?: Same[] | undefined } = {}
): Promise<number> {
	return db.transaction(async (step) => {
		const text = everything({ body, steps, viewer, why });
		// Before it is there itself.
		const alike = await findSimilar(step, { kind, title, text });
		const [added] = await step
			.insert(post)
			.values({
				kind,
				title,
				body,
				steps: steps || null,
				viewer: viewer || null,
				why: why || null,
				...wordsToKeep(title, text),
				authorId,
				hidden: held ? 'held' : null
			})
			.returning({ id: post.id });
		if (!added) throw new Error('The database kept no post');
		await step.insert(vote).values({ postId: added.id, personId: authorId });
		await savePictures(step, { postId: added.id }, pictures);
		await keepAlike(step, added.id, alike);
		if (same) {
			// The AI said it while they wrote: ai/look.ts does not ask again.
			await keepSame(step, added.id, same);
			await step.insert(aiLook).values({ postId: added.id, comparedAt: new Date() });
		}
		return added.id;
	});
}

/** The team looks at those that say the same thing, even when their author said they do not. */
async function keepAlike(step: Database, postId: number, found: SimilarPost[]): Promise<void> {
	const pairs = found
		.filter((one) => one.very)
		.map(({ id, shared }, place) => ({ postId, otherId: id, place, shared }));
	if (pairs.length > 0) await step.insert(lookAlike).values(pairs);
}

/** What someone wrote in a post, as they typed it, for them to change it. */
export interface Correctable extends Details {
	title: string;
	pictures: PictureRow[];
}

/** One post of theirs, whatever the page asks. */
const own = (board: Board, id: number, authorId: string) =>
	and(eq(post.id, id), eq(post.kind, kindOf(board)), eq(post.authorId, authorId));

/** Nothing when it is not theirs, or when it cannot change any more: isCorrectable. */
export async function readCorrectable(
	db: Database,
	board: Board,
	id: number,
	authorId: string
): Promise<Correctable | undefined> {
	const [[found], pictures] = await Promise.all([
		db
			.select()
			.from(post)
			.where(own(board, id, authorId)),
		readPictureRows(db, eq(picture.postId, id))
	]);
	if (!found || !isCorrectable(found)) return undefined;
	const { title, body, steps, viewer, why } = found;
	return { title, body, steps: steps ?? '', viewer: viewer ?? '', why: why ?? '', pictures };
}

/**
 * Changes a post for its author, for as long as nobody of the team started on it. Everyone sees that it
 * was changed; the text of before is not kept. False when it cannot change any more.
 */
export async function correctPost(
	db: Database,
	board: Board,
	id: number,
	authorId: string,
	{ title, body, steps, viewer, why }: Details & { title: string },
	pictures: SentPictures,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		// The team may be starting on it at this very moment: steps.ts takes the same lock.
		const [found] = await step
			.select()
			.from(post)
			.where(own(board, id, authorId))
			.for('update');
		if (!found || !isCorrectable(found)) return false;
		const drawn = await changePictures(step, { postId: id }, pictures);
		const said = { title, body, steps: steps || null, why: why || null };
		const saysElse = (Object.keys(said) as (keyof typeof said)[]).some(
			(one) => said[one] !== found[one]
		);
		if (!drawn && !saysElse && (viewer || null) === found.viewer) return true;
		const text = everything({ body, steps, viewer, why });
		await step
			.update(post)
			.set({ ...said, viewer: viewer || null, ...wordsToKeep(title, text), editedAt: now })
			.where(eq(post.id, id));
		if (!drawn && !saysElse) return true;
		await outdateReports(step, { postId: id });
		// What the AI said of it, and the ones that looked the same, were about the text of before. The AI
		// looks again: ai/look.ts.
		await step.delete(aiLook).where(eq(aiLook.postId, id));
		await step.delete(lookAlike).where(eq(lookAlike.postId, id));
		const alike = await findSimilar(step, { kind: found.kind, title, text, not: [id] });
		await keepAlike(step, id, alike);
		return true;
	});
}

/** What someone typed, where it must not become a sign of Markdown. */
export const asTyped = (text: string) => text.replace(/([\\*_`~[\]])/g, '\\$1');

/** A whole post as one text: what a comment has when the post becomes one. */
export function asComment({ body, steps, viewer, why }: Details, words: Messages['post']): string {
	return [
		body,
		steps && `**${words.steps}**\n\n${steps}`,
		why && `**${words.why}**\n\n${why}`,
		viewer && `**${words.viewer}** ${asTyped(viewer)}`
	]
		.filter(Boolean)
		.join('\n\n');
}

/**
 * "It is the same as this one": their vote goes there, and what they wrote becomes a comment. False
 * when that post is not there.
 */
export async function joinPost(
	db: Database,
	board: Board,
	id: number,
	personId: string,
	details: Details,
	pictures: ReadyPicture[],
	{ post: words }: Messages
): Promise<boolean> {
	return db.transaction(async (step) => {
		if (!(await setVote(step, board, id, personId, true))) return false;
		return addComment(step, board, id, personId, asComment(details, words), pictures);
	});
}
