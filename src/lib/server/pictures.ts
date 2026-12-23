import { and, asc, eq, isNull, max, notInArray, or, sql, type SQL } from 'drizzle-orm';
import sharp from 'sharp';
import {
	HEAVIEST_PICTURE,
	LARGEST_SIDE,
	MOST_PICTURES,
	type PictureRow,
	type PictureSize
} from '../board.ts';
import type { Database } from './db/index.ts';
import { comment, picture, post } from './db/schema.ts';
import { HourlyLimit } from './limit.ts';

// Pictures people add. The hub never keeps the file it receives: it reads the picture and makes a
// new one, so that nothing else comes with it, not even where and when it was taken.

// Only what people take and paste. The rest of what this library can read is never needed, and a
// drawing (SVG) can hold more than a picture.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({
	operation: [
		'VipsForeignLoadJpegBuffer',
		'VipsForeignLoadPngBuffer',
		'VipsForeignLoadWebpBuffer',
		'VipsForeignLoadNsgifBuffer',
		'VipsForeignLoadHeifBuffer'
	]
});
// The hub reads one picture now and then, and has other things to do with the memory.
sharp.cache(false);
sharp.concurrency(1);

/** A small file can be a picture so large that it fills the memory. */
export const MOST_PIXELS = 50_000_000;
const SMALL_SIDE = 800;
const BLURRED_SIDE = 32;

/** A picture made again, ready to be kept. */
export interface ReadyPicture extends Record<PictureSize, Uint8Array> {
	adult: boolean;
	width: number;
	height: number;
}

/** The pictures of a form: the new ones, and those of before that stay. */
export interface SentPictures {
	added: ReadyPicture[];
	kept: { id: string; adult: boolean }[];
}

export type Refusal =
	{ why: 'pictures' } | { why: 'picture'; name: string } | { why: 'too-many'; minutes: number };

/** Pictures one person sends, the refused ones too: everyone waits while one is made. */
export const PICTURES_AN_HOUR = 200;
export const received = new HourlyLimit(PICTURES_AN_HOUR);

// One at a time, whoever sends it: a dozen at once would take all the memory of the hub.
let line: Promise<unknown> = Promise.resolve();

/** Reads a picture when its turn comes. Nothing when it is not one. */
export function inLine<Made>(make: () => Promise<Made>): Promise<Made | undefined> {
	const made = line.then(make).catch(() => undefined);
	line = made;
	return made;
}

/** Makes a picture again. Nothing when it is not one. */
export function makeAgain(file: Uint8Array, adult = false): Promise<ReadyPicture | undefined> {
	return inLine(() => make(file, adult));
}

async function make(file: Uint8Array, adult: boolean): Promise<ReadyPicture> {
	const whole = await sharp(file, { limitInputPixels: MOST_PIXELS })
		.autoOrient()
		.resize({ width: LARGEST_SIDE, height: LARGEST_SIDE, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 86 })
		.toBuffer({ resolveWithObject: true });
	const smaller = (side: number) =>
		sharp(whole.data).resize({
			width: side,
			height: side,
			fit: 'inside',
			withoutEnlargement: true
		});
	return {
		adult,
		width: whole.info.width,
		height: whole.info.height,
		large: whole.data,
		small: await smaller(SMALL_SIDE).webp({ quality: 80 }).toBuffer(),
		blurred: await smaller(BLURRED_SIDE).blur(1.5).webp({ quality: 50 }).toBuffer()
	};
}

/**
 * Reads the pictures of a form (src/lib/writing/Editor.svelte): the files in `picture`, the places
 * of the adult ones in `adult` ("all" without a script), and for a text that is changed, those that
 * stay in `kept` and `kept-adult`.
 */
export async function readPictures(
	form: FormData,
	personId: string
): Promise<SentPictures | Refusal> {
	const files = form
		.getAll('picture')
		.filter((one): one is File => typeof one !== 'string' && one.size > 0);
	const words = (field: string) =>
		form.getAll(field).filter((one): one is string => typeof one === 'string');
	const keptAdult = words('kept-adult');
	const kept = words('kept').map((id) => ({ id, adult: keptAdult.includes(id) }));
	if (files.length + kept.length > MOST_PICTURES) return { why: 'pictures' };

	const adult = words('adult');
	const added: ReadyPicture[] = [];
	for (const [place, file] of files.entries()) {
		const wait = received.take(personId);
		if (wait) return { why: 'too-many', ...wait };
		const made =
			file.size <= HEAVIEST_PICTURE
				? await makeAgain(
						new Uint8Array(await file.arrayBuffer()),
						adult.includes('all') || adult.includes(String(place))
					)
				: undefined;
		if (!made) return { why: 'picture', name: file.name.slice(0, 80) };
		added.push(made);
	}
	return { added, kept };
}

/** Fails where the pictures cannot be read, instead of on the first one someone sends. */
export async function checkPictures(): Promise<void> {
	const dot = { width: 1, height: 1, channels: 3, background: '#8b5cf6' } as const;
	const file = await sharp({ create: dot }).png().toBuffer();
	if (!(await makeAgain(file))) throw new Error('The hub cannot read pictures here');
}

/** The text a picture is of. */
type Owner =
	| { postId: number }
	| { commentId: number }
	| { messageId: number }
	| { taskId: number }
	| { taskCommentId: number }
	| { feedPostId: number }
	| { testAnswerId: number };

function isOf(owner: Owner): SQL {
	if ('postId' in owner) return eq(picture.postId, owner.postId);
	if ('commentId' in owner) return eq(picture.commentId, owner.commentId);
	if ('messageId' in owner) return eq(picture.messageId, owner.messageId);
	if ('taskId' in owner) return eq(picture.taskId, owner.taskId);
	if ('taskCommentId' in owner) return eq(picture.taskCommentId, owner.taskCommentId);
	if ('testAnswerId' in owner) return eq(picture.testAnswerId, owner.testAnswerId);
	return eq(picture.feedPostId, owner.feedPostId);
}

export async function savePictures(
	db: Database,
	owner: Owner,
	pictures: ReadyPicture[],
	from = 0
): Promise<void> {
	if (pictures.length === 0) return;
	await db
		.insert(picture)
		.values(pictures.map((one, index) => ({ ...one, ...owner, place: from + index })));
}

/** Brings the pictures of a text to what was sent with it. True when something changed. */
export async function changePictures(
	db: Database,
	owner: Owner,
	{ added, kept }: SentPictures
): Promise<boolean> {
	const before = await readPictureRows(db, isOf(owner));
	const stay = kept.filter((one) => before.some((each) => each.id === one.id));
	const ids = stay.map((one) => one.id);
	await db
		.delete(picture)
		.where(and(isOf(owner), ids.length ? notInArray(picture.id, ids) : undefined));
	const marked = stay.filter(
		(one) => before.find((each) => each.id === one.id)?.adult !== one.adult
	);
	for (const { id, adult } of marked) {
		await db
			.update(picture)
			.set({ adult })
			.where(and(eq(picture.id, id), isOf(owner)));
	}
	const [last] = await db
		.select({ place: max(picture.place) })
		.from(picture)
		.where(isOf(owner));
	await savePictures(db, owner, added, (last?.place ?? -1) + 1);
	return added.length > 0 || marked.length > 0 || stay.length !== before.length;
}

/** The one a picture is of, when it is one of many on a page. */
interface OfMany {
	commentId: number | null;
	messageId: number | null;
	taskCommentId: number | null;
	feedPostId: number | null;
	testAnswerId: number | null;
}

/** What a page needs to know about pictures, never the pictures themselves. */
export async function readPictureRows(
	db: Database,
	where: SQL | undefined
): Promise<(PictureRow & OfMany)[]> {
	return db
		.select({
			id: picture.id,
			commentId: picture.commentId,
			messageId: picture.messageId,
			feedPostId: picture.feedPostId,
			taskCommentId: picture.taskCommentId,
			testAnswerId: picture.testAnswerId,
			adult: picture.adult,
			width: picture.width,
			height: picture.height
		})
		.from(picture)
		.where(where)
		.orderBy(asc(picture.place), asc(picture.id));
}

/**
 * One picture. Those of a removed comment are gone with it, and those of a post or a comment that
 * everyone does not see are for its author and the moderators. Those of a private request, of a task, of
 * the wall of the team and of a test are never found here: src/lib/server/requests.ts, tasks.ts, feed.ts
 * and tests.ts.
 */
export async function readPicture(
	db: Database,
	id: string,
	size: PictureSize,
	viewer?: string,
	moderates = false
): Promise<Uint8Array | undefined> {
	const by = (author: typeof post.authorId | typeof comment.authorId) =>
		viewer ? eq(author, viewer) : undefined;
	const [found] = await db
		.select({ file: picture[size] })
		.from(picture)
		.leftJoin(comment, eq(comment.id, picture.commentId))
		.innerJoin(post, eq(post.id, sql`coalesce(${picture.postId}, ${comment.postId})`))
		.where(
			and(
				eq(picture.id, id),
				isNull(comment.removedAt),
				...(moderates
					? []
					: [
							or(isNull(post.hidden), by(post.authorId)),
							or(isNull(comment.hiddenAt), by(comment.authorId))
						])
			)
		);
	return found?.file;
}
