import { createHash } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { BroughtArticle } from '../../import.ts';
import { readBroughtArticle, withPictures, type ArticleArrived } from '../../importing.ts';
import type { Database } from '../db/index.ts';
import { blogPost, blogText, picture } from '../db/schema.ts';
import { makeAgain, type ReadyPicture } from '../pictures.ts';
import { keepCount, whileClosed } from './parts.ts';
import type { PictureCame, PictureOfArticle } from './pictures.ts';

// The articles of the former site, for the blog (docs/SPEC.md, section 12). One is known by its address,
// and comes once: the team may work on it from then on.

/**
 * The number of a picture is made from its file, so that the text has it before the picture is there.
 * Until then, nobody sees that one is missing: the site leaves out what it does not find.
 */
function numberOf(slug: string, file: string): string {
	const made = createHash('sha256').update(`${slug}/${file}`).digest('hex');
	const parts = [made.slice(0, 8), made.slice(8, 12), `8${made.slice(13, 16)}`];
	return [...parts, `8${made.slice(17, 20)}`, made.slice(20, 32)].join('-');
}

const inText = (id: string) => `(picture:${id})`;

/** Brings one article, and says which pictures it lacks. Nothing on an open hub. */
export async function bringArticle(
	db: Database,
	by: { id: string },
	given: unknown,
	now = new Date()
): Promise<ArticleArrived | undefined> {
	return whileClosed(db, async (step) => {
		const read = readBroughtArticle(given, now);
		if ('refused' in read) return { is: 'refused', why: read.refused };
		const one = read.read;
		const isNew = (await step.$count(blogPost, eq(blogPost.slug, one.slug))) === 0;
		if (isNew) {
			await addArticle(step, one);
			await keepCount(step, by, 'articles', { count: 1 }, now);
		}
		return { is: isNew ? 'new' : 'same', lacks: await findLacking(step, one) };
	});
}

async function addArticle(
	step: Database,
	{ slug, kind, at, free, cover, texts }: BroughtArticle
): Promise<void> {
	const [added] = await step
		.insert(blogPost)
		.values({
			slug,
			kind,
			free,
			publishedAt: new Date(at),
			createdAt: new Date(at),
			coverSays: cover?.says ?? ''
		})
		.returning({ id: blogPost.id });
	if (!added) throw new Error('The database kept no article');
	await step.insert(blogText).values(
		texts.map(({ body, ...text }) => ({
			...text,
			blogPostId: added.id,
			body: withPictures(body, (file) => numberOf(slug, file))
		}))
	);
}

type Wanted = Omit<PictureOfArticle, 'slug'>;

async function findLacking(
	step: Database,
	{ slug, cover, pictures }: BroughtArticle
): Promise<Wanted[]> {
	const lacks: Wanted[] = [];
	for (const file of new Set([...(cover ? [cover.file] : []), ...pictures])) {
		const one = { file, cover: file === cover?.file };
		if ((await findPlace(step, slug, one))?.free) lacks.push(one);
	}
	return lacks;
}

/** The article, and whether it waits for this picture: nobody took it out of its text meanwhile. */
async function findPlace(step: Database, slug: string, { file, cover }: Wanted) {
	const [post] = await step
		.select()
		.from(blogPost)
		.where(and(eq(blogPost.slug, slug), isNull(blogPost.removedAt)))
		.for('update');
	if (!post) return undefined;
	const id = numberOf(slug, file);
	const its = await step
		.select({ body: blogText.body })
		.from(blogText)
		.where(eq(blogText.blogPostId, post.id));
	const [there] = await step.select({ id: picture.id }).from(picture).where(eq(picture.id, id));
	// Someone who changed what is around the text chose its cover too.
	const asCover = cover && !post.coverId && !post.editedAt && !post.madeBy;
	const isWanted = asCover || its.some(({ body }) => body.includes(inText(id)));
	return { post: post.id, id, asCover, free: !there && isWanted };
}

/** Adds a picture where an article waits for it. */
export async function bringArticlePicture(
	db: Database,
	{ slug, ...wanted }: PictureOfArticle,
	read: () => Promise<Uint8Array | undefined>
): Promise<PictureCame> {
	const look = await whileClosed(db, async (step): Promise<PictureCame> => {
		const at = await findPlace(step, slug, wanted);
		return !at ? 'nowhere' : at.free ? 'added' : 'there';
	});
	if (look !== 'added') return look ?? 'open';
	const file = await read();
	const made = file && (await makeAgain(file));
	if (!made) return 'no-picture';
	return (await whileClosed(db, (step) => addPicture(step, slug, wanted, made))) ?? 'open';
}

async function addPicture(
	step: Database,
	slug: string,
	wanted: Wanted,
	made: ReadyPicture
): Promise<PictureCame> {
	const at = await findPlace(step, slug, wanted);
	if (!at) return 'nowhere';
	// The same one may have come from another page meanwhile.
	if (!at.free) return 'there';
	const place = await step.$count(picture, eq(picture.blogPostId, at.post));
	await step.insert(picture).values({ ...made, id: at.id, blogPostId: at.post, place });
	if (at.asCover) {
		await step.update(blogPost).set({ coverId: at.id }).where(eq(blogPost.id, at.post));
	}
	return 'added';
}
