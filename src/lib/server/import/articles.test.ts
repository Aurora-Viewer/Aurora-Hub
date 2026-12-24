import { asc, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import type { BroughtArticle } from '../../import.ts';
import { readActivity } from '../activity.ts';
import { publishBlogPost, saveBlogText, unpublishBlogPost } from '../blog/posts.ts';
import { readBlogPicture, readSitePosts } from '../blog/site.ts';
import type { Database } from '../db/index.ts';
import { blogPost, blogText, change, picture } from '../db/schema.ts';
import { openForTests } from '../db/testing.ts';
import { bringArticle, bringArticlePicture } from './articles.ts';
import { anArticle, closeHub, drawPicture, newPerson, NOW } from './testing.ts';

let db: Database;
let founder: Awaited<ReturnType<typeof newPerson>>;
const SITE = 'https://hub.example';

const COVER = { file: 'blog-cover.webp', cover: true };
const LAMP = { file: 'blog-lamp.webp', cover: false };
const bring = (one: BroughtArticle) => bringArticle(db, founder, one, NOW);
const send = (slug: string, which: typeof COVER) =>
	bringArticlePicture(db, { slug, ...which }, drawPicture);
const find = async (slug: string) => {
	const [found] = await db.select().from(blogPost).where(eq(blogPost.slug, slug));
	return found!;
};
const textsOf = async (slug: string) =>
	db
		.select()
		.from(blogText)
		.where(eq(blogText.blogPostId, (await find(slug)).id))
		.orderBy(asc(blogText.language));
const picturesOf = async (slug: string) =>
	db
		.select()
		.from(picture)
		.where(eq(picture.blogPostId, (await find(slug)).id));
/** What everyone reads. */
const onSite = async (slug: string) =>
	(await readSitePosts(db, SITE, NOW)).posts.find((one) => one.slug === slug);

beforeAll(async () => {
	db = await openForTests();
	founder = await newPerson(db, 'founder');
}, 60_000);
beforeEach(() => closeHub(db));

it('one that is new here is on the site at once, by the whole team, at its old address', async () => {
	const french = {
		language: 'fr' as const,
		title: 'Lanternes',
		summary: 'Elles éclairent.',
		body: 'Voilà.'
	};
	const one = anArticle();
	expect(await bring({ ...one, texts: [...one.texts, french] })).toEqual({
		is: 'new',
		lacks: [COVER, LAMP]
	});
	expect(await find(one.slug)).toMatchObject({
		kind: 'blog',
		publishedAt: new Date(one.at),
		free: true,
		authorId: null,
		madeBy: null,
		coverSays: 'A lantern'
	});
	expect(await onSite(one.slug)).toMatchObject({
		date: one.at,
		byTeam: true,
		freeToShare: true,
		cover: null,
		languages: {
			en: { title: 'Lanterns', summary: 'They light the way.' },
			fr: { title: 'Lanternes', summary: 'Elles éclairent.' }
		}
	});
});

it('its pictures come one at a time, and readers never see that one is missing', async () => {
	const { slug, ...rest } = anArticle();
	await bring({ slug, ...rest });
	const html = async () => (await onSite(slug))?.languages.en?.html;
	expect(await html()).toBe('<p>Look:</p><p>That is all.</p>');
	expect(await send(slug, LAMP)).toBe('added');
	const [lamp] = await picturesOf(slug);
	expect(await html()).toContain(`<img src="${SITE}/pictures/${lamp!.id}/large" alt="A lamp"`);
	expect((await textsOf(slug))[0]?.body).toContain(`![A lamp](picture:${lamp!.id})`);
	expect(await readBlogPicture(db, lamp!.id, 'large', undefined, NOW)).toMatchObject({
		open: true
	});
	expect((await onSite(slug))?.cover).toBeNull();
	expect(await send(slug, COVER)).toBe('added');
	expect((await onSite(slug))?.cover).toMatchObject({ description: 'A lantern', width: 6 });
});

it('started again in the middle, it gets what it lacks and nothing doubles', async () => {
	const one = anArticle();
	await bring(one);
	await send(one.slug, COVER);
	expect(await bring(one)).toEqual({ is: 'same', lacks: [LAMP] });
	await send(one.slug, LAMP);
	expect(await send(one.slug, LAMP)).toBe('there');
	expect(await send(one.slug, COVER)).toBe('there');
	expect(await bring(one)).toEqual({ is: 'same', lacks: [] });
	expect(await picturesOf(one.slug)).toHaveLength(2);
	expect(await textsOf(one.slug)).toHaveLength(1);
});

it('a cover that is in the text too is one picture', async () => {
	const which = { file: LAMP.file, cover: true };
	const one = anArticle({ cover: { file: LAMP.file, says: 'A lamp' } });
	expect(await bring(one)).toEqual({ is: 'new', lacks: [which] });
	await send(one.slug, which);
	const { coverId } = await find(one.slug);
	expect((await textsOf(one.slug))[0]?.body).toContain(coverId);
	expect(await picturesOf(one.slug)).toHaveLength(1);
});

it('one that is already here stays as the team made it', async () => {
	const one = anArticle();
	await bring(one);
	const { id } = await find(one.slug);
	const mine = { language: 'en' as const, title: 'Our lanterns', body: 'All new.' };
	await saveBlogText(db, id, { ...mine, version: 'first' }, NOW);
	await db.update(blogPost).set({ editedAt: NOW, coverSays: '' }).where(eq(blogPost.id, id));
	// Neither its texts, nor pictures that nothing waits for any more.
	expect(await bring({ ...one, free: false })).toEqual({ is: 'same', lacks: [] });
	expect(await send(one.slug, LAMP)).toBe('there');
	expect(await send(one.slug, COVER)).toBe('there');
	expect(await textsOf(one.slug)).toMatchObject([mine]);
	expect(await find(one.slug)).toMatchObject({ free: true, coverId: null });
});

it('one that the team wrote here at the same address stays theirs', async () => {
	const one = anArticle();
	await db.insert(blogPost).values({ slug: one.slug, madeBy: founder.id, publishedAt: NOW });
	expect(await bring(one)).toEqual({ is: 'same', lacks: [] });
	expect(await send(one.slug, COVER)).toBe('there');
	expect(await textsOf(one.slug)).toEqual([]);
});

it('its address stays when it is taken off the site, and published again', async () => {
	const { slug, ...rest } = anArticle();
	await bring({ slug, ...rest });
	const { id } = await find(slug);
	expect(await unpublishBlogPost(db, founder, id, NOW)).toBe(true);
	expect(await publishBlogPost(db, founder, id, undefined, NOW)).toBe('done');
	expect(await find(slug)).toMatchObject({ id, publishedAt: NOW });
});

it('one that was deleted here does not come back, nor its pictures', async () => {
	const one = anArticle();
	await bring(one);
	await db.update(blogPost).set({ removedAt: NOW }).where(eq(blogPost.slug, one.slug));
	expect(await bring(one)).toEqual({ is: 'same', lacks: [] });
	expect(await send(one.slug, LAMP)).toBe('nowhere');
	expect(await send('no-such-article', LAMP)).toBe('nowhere');
});

it('one that cannot be read is refused, and nothing comes on an open hub', async () => {
	const one = anArticle();
	const odd = { ...one, slug: undefined };
	expect(await bringArticle(db, founder, odd)).toEqual({ is: 'refused', why: 'unreadable' });
	await bring(one);
	await closeHub(db, false);
	expect(await send(one.slug, LAMP)).toBe('open');
	expect(await bring(anArticle())).toBeUndefined();
});

it('the log says how many came', async () => {
	await db.delete(change);
	await bring(anArticle());
	await bring(anArticle());
	const { rows } = await readActivity(db, 100);
	expect(rows.filter(({ deed }) => deed.is === 'import')).toMatchObject([
		{ deed: { did: 'articles', count: 2 } }
	]);
});
