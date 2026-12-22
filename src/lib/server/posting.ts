import { LONGEST_BODY, LONGEST_MORE, readTyped, type Board, type Kind } from '../board.ts';
import { typed } from '../form.ts';
import type { Messages } from '../i18n/en.ts';
import { readViewer } from '../viewer.ts';
import { keepSame, type Same } from './ai/same.ts';
import { setVote } from './board.ts';
import { addComment, isEmpty } from './comments.ts';
import type { Database } from './db/index.ts';
import { aiLook, lookAlike, post, vote } from './db/schema.ts';
import { savePictures, type ReadyPicture } from './pictures.ts';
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
		// The team looks at those that say the same thing, even when their author said they do not.
		const alike = (await findSimilar(step, { kind, title, text })).filter((one) => one.very);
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
		if (alike.length > 0) {
			await step
				.insert(lookAlike)
				.values(
					alike.map(({ id, shared }, place) => ({ postId: added.id, otherId: id, place, shared }))
				);
		}
		if (same) {
			// The AI said it while they wrote: ai/look.ts does not ask again.
			await keepSame(step, added.id, same);
			await step.insert(aiLook).values({ postId: added.id, comparedAt: new Date() });
		}
		return added.id;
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
