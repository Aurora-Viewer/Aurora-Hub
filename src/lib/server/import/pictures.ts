import { and, eq, isNull, ne, or } from 'drizzle-orm';
import { SOURCES, type Source } from '../../board.ts';
import { MOST_BROUGHT_PICTURES } from '../../importing.ts';
import type { Database } from '../db/index.ts';
import { comment, picture, post } from '../db/schema.ts';
import { makeAgain, savePictures } from '../pictures.ts';
import { whileClosed } from './parts.ts';

// The pictures of what the import brings, one at a time. Each one is made again, like any other.

/** Which picture it is: its place in a post, or in one of its comments. */
export interface PlaceOfPicture {
	source: Source;
	number: number;
	comment: number | undefined;
	place: number;
}

/** One of an article, by its file. */
export interface PictureOfArticle {
	slug: string;
	file: string;
	cover: boolean;
}

/** What its address says. Nothing when something in it is odd. */
export function readPlaceOfPicture(
	params: URLSearchParams
): PlaceOfPicture | PictureOfArticle | undefined {
	const [slug, file] = [params.get('article'), params.get('file')];
	if (slug && file) return { slug, file, cover: params.get('cover') === 'yes' };
	const read = (name: string) => {
		const typed = params.get(name) ?? '';
		return /^\d{1,15}$/.test(typed) ? Number(typed) : undefined;
	};
	const source = SOURCES.find((one) => one === params.get('source'));
	const [number, place, inComment] = [read('number'), read('place'), read('comment')];
	if (!source || !number || place === undefined || place >= MOST_BROUGHT_PICTURES) return undefined;
	if (params.has('comment') && !inComment) return undefined;
	return { source, number, comment: inComment, place };
}

/** Where it goes, and whether that place is free. Nothing when what it is of is not there. */
async function findPlace(db: Database, { source, number, comment: its, place }: PlaceOfPicture) {
	const [owner] =
		its === undefined
			? await db
					.select({ postId: post.id })
					.from(post)
					.where(
						and(
							eq(post.source, source),
							eq(post.sourceNumber, number),
							or(isNull(post.hidden), ne(post.hidden, 'merged'))
						)
					)
					.for('update')
			: await db
					.select({ commentId: comment.id })
					.from(comment)
					.where(
						and(
							eq(comment.source, source),
							eq(comment.sourceNumber, its),
							isNull(comment.removedAt)
						)
					)
					.for('update');
	if (!owner) return undefined;
	const isIts =
		'postId' in owner ? eq(picture.postId, owner.postId) : eq(picture.commentId, owner.commentId);
	return { owner, taken: (await db.$count(picture, and(isIts, eq(picture.place, place)))) > 0 };
}

export type PictureCame =
	| 'added'
	/** It is there already. */
	| 'there'
	/** What it is of is not there, or not any more. */
	| 'nowhere'
	| 'no-picture'
	/** The hub is open. */
	| 'open';

/** Adds a picture where it is missing. The file is read only once its place is known to be free. */
export async function bringPicture(
	db: Database,
	at: PlaceOfPicture,
	read: () => Promise<Uint8Array | undefined>
): Promise<PictureCame> {
	const look = await whileClosed(db, async (step) => {
		const found = await findPlace(step, at);
		return !found ? 'nowhere' : found.taken ? 'there' : 'free';
	});
	if (look !== 'free') return look ?? 'open';
	const file = await read();
	const made = file && (await makeAgain(file));
	if (!made) return 'no-picture';
	const done = await whileClosed(db, async (step) => {
		// The same one may have come from another page meanwhile.
		const found = await findPlace(step, at);
		if (!found) return 'nowhere';
		if (found.taken) return 'there';
		await savePictures(step, found.owner, [made], at.place);
		return 'added';
	});
	return done ?? 'open';
}
