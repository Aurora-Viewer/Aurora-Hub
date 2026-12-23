import { createHash } from 'node:crypto';
import { and, desc, eq, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { BlogKind } from '../../blog.ts';
import type { PictureSize } from '../../board.ts';
import { LOCALES, type Locale } from '../../i18n/index.ts';
import { can, type Holder } from '../../roles.ts';
import { plainArticle, readArticle } from '../../writing/written.ts';
import type { Database } from '../db/index.ts';
import { blogPost, blogText, person, picture } from '../db/schema.ts';
import { drawBlocks } from './html.ts';

// What everyone gets of the blog, without an account: Aurora's site reads it (docs/SPEC.md, section
// 7.9). A post is there once its time has come, and as long as nobody takes it off.

/** Changes when what is below means something else, and not when something is added to it. */
export const FORMAT = 1;
/** Who is shown when nobody is. */
const TEAM = 'The Aurora team';
/** Of a text without a summary, its start. */
const START = 200;

const isOut = (now: Date) => and(lte(blogPost.publishedAt, now), isNull(blogPost.removedAt));
/** The site has a version once it has a title and a text. */
const isRead = and(isNull(blogText.removedAt), ne(blogText.title, ''), ne(blogText.body, ''));

interface SitePicture {
	url: string;
	description: string;
	width: number;
	height: number;
}

export interface SitePost {
	/** The end of its address on the site. It never changes. */
	slug: string;
	kind: BlogKind;
	date: string;
	changed: string;
	author: string;
	/** The author is the whole team: the site can say it in the language of who reads. */
	byTeam: boolean;
	tags: string[];
	/** CC BY 4.0. */
	freeToShare: boolean;
	cover: SitePicture | null;
	/** English is always there, for who reads a language that is not. */
	languages: Partial<Record<Locale, { title: string; summary: string; html: string }>>;
}

/** The posts of the site, the newest first. */
export async function readSitePosts(
	db: Database,
	hub: string,
	now = new Date()
): Promise<{ version: number; posts: SitePost[] }> {
	const posts = await db
		.select({ post: blogPost, author: person.username })
		.from(blogPost)
		.leftJoin(person, eq(person.id, blogPost.authorId))
		.where(isOut(now))
		.orderBy(desc(blogPost.publishedAt), desc(blogPost.id));
	const ids = posts.map(({ post }) => post.id);
	const [texts, pictures] = await Promise.all([
		db
			.select()
			.from(blogText)
			.where(and(inArray(blogText.blogPostId, ids), isRead)),
		db
			.select({
				id: picture.id,
				blogPostId: picture.blogPostId,
				width: picture.width,
				height: picture.height
			})
			.from(picture)
			.where(inArray(picture.blogPostId, ids))
	]);
	return {
		version: FORMAT,
		posts: posts.flatMap(({ post, author }) => {
			if (!post.publishedAt || !post.slug) return [];
			const its = texts.filter((one) => one.blogPostId === post.id);
			const find = (id: string | null) => {
				const found = pictures.find((one) => one.id === id && one.blogPostId === post.id);
				if (!found) return undefined;
				const { width, height } = found;
				return { address: `${hub}/pictures/${found.id}/large`, width, height };
			};
			const cover = find(post.coverId);
			const changes = [post.publishedAt, post.editedAt, ...its.map((one) => one.editedAt)];
			return {
				slug: post.slug,
				kind: post.kind,
				date: post.publishedAt.toISOString(),
				changed: new Date(Math.max(...changes.map((at) => at?.getTime() ?? 0))).toISOString(),
				author: author ?? TEAM,
				byTeam: author === null,
				tags: post.tags,
				freeToShare: post.free,
				cover: cover
					? {
							url: cover.address,
							description: post.coverSays,
							width: cover.width,
							height: cover.height
						}
					: null,
				languages: Object.fromEntries(
					LOCALES.flatMap((language) => {
						const text = its.find((one) => one.language === language);
						if (!text) return [];
						const written = readArticle(text.body);
						const summary = text.summary || startOf(plainArticle(written));
						return [[language, { title: text.title, summary, html: drawBlocks(written, find) }]];
					})
				)
			};
		})
	};
}

/** The first words of a text, for a post without a summary. */
export function startOf(text: string): string {
	if (text.length <= START) return text;
	const cut = text.slice(0, START);
	// Not in the middle of a word, where there are spaces between them.
	return `${cut.replace(/\s+\S*$/, '').replace(/[\s,;:.–-]+$/, '')}…`;
}

/** What tells one answer from the next. */
export const tagOf = (text: string): string =>
	`"${createHash('sha256').update(text).digest('base64url').slice(0, 22)}"`;

/**
 * A picture of the blog. Everyone sees those that are on the site: the cover, and those of its texts.
 * The others are for who writes the blog.
 */
export async function readBlogPicture(
	db: Database,
	id: string,
	size: PictureSize,
	who: Holder | undefined,
	now = new Date()
): Promise<{ file: Uint8Array; open: boolean } | undefined> {
	const isShown = sql<boolean>`${and(
		isOut(now),
		or(
			eq(blogPost.coverId, picture.id),
			sql`exists (select 1 from ${blogText} where ${and(
				eq(blogText.blogPostId, blogPost.id),
				isRead,
				sql`position('(picture:' || ${picture.id} || ')' in ${blogText.body}) > 0`
			)})`
		)
	)}`;
	const [found] = await db
		.select({ file: picture[size], open: sql<boolean>`coalesce(${isShown}, false)` })
		.from(picture)
		.innerJoin(blogPost, eq(blogPost.id, picture.blogPostId))
		.where(and(eq(picture.id, id), isNull(blogPost.removedAt)));
	return found && (found.open || can(who, 'blog')) ? found : undefined;
}
