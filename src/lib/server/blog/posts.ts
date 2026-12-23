import {
	and,
	asc,
	desc,
	eq,
	exists,
	gt,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lte,
	ne,
	or,
	sql
} from 'drizzle-orm';
import {
	FIRST_LANGUAGE,
	lengthOf,
	MOST_BLOG_PICTURES,
	slugFor,
	stateOf,
	type BlogAuthor,
	type BlogPage,
	type BlogRefusal,
	type BlogRow,
	type BlogSearch,
	type BlogSettings,
	type BlogText
} from '../../blog.ts';
import type { BlogChange } from '../../activity.ts';
import type { PictureRow } from '../../board.ts';
import { clockAt, TEAM_ZONE } from '../../days.ts';
import { LOCALES, type Locale } from '../../i18n/index.ts';
import { rightsOf, ROLES, type Role } from '../../roles.ts';
import { readArticle, type ArticleBlock } from '../../writing/written.ts';
import { keepChange } from '../activity.ts';
import { REMOVED_LASTS } from '../comments.ts';
import type { Database } from '../db/index.ts';
import { blogPost, blogText, change, person, picture } from '../db/schema.ts';
import { readPictureRows, type ReadyPicture } from '../pictures.ts';
import { readChoices } from '../members.ts';

// The posts of the blog, for who writes them: everyone here has the right to, and the pages ask for it
// first. What everyone else gets of them is in site.ts.

type Post = typeof blogPost.$inferSelect;

const isThere = isNull(blogPost.removedAt);
const isHere = isNull(blogText.removedAt);
const isIn = (id: number, language: Locale) =>
	and(eq(blogText.blogPostId, id), eq(blogText.language, language));

/** What it was when it was read. */
const versionOf = (one: { editedAt: Date | null }) => one.editedAt?.toISOString() ?? 'first';

const dayOf = (at: Date) => clockAt(at, TEAM_ZONE).day;

/** Nobody gets them back any more. */
async function eraseRemoved(db: Database, now: Date): Promise<void> {
	const late = new Date(now.getTime() - REMOVED_LASTS);
	await db.delete(blogPost).where(lte(blogPost.removedAt, late));
	await db.delete(blogText).where(lte(blogText.removedAt, late));
}

async function lockPost(db: Database, id: number): Promise<Post | undefined> {
	const [found] = await db
		.select()
		.from(blogPost)
		.where(and(eq(blogPost.id, id), isThere))
		.for('update');
	return found;
}

async function readTitle(db: Database, id: number): Promise<string> {
	const [found] = await db
		.select({ title: blogText.title })
		.from(blogText)
		.where(isIn(id, FIRST_LANGUAGE));
	return found?.title ?? '';
}

async function keepIt(
	db: Database,
	by: { id: string },
	id: number,
	after: BlogChange,
	now: Date
): Promise<void> {
	const name = await readTitle(db, id);
	await keepChange(db, by, { what: 'blog', name, before: String(id), after }, now);
}

/** The list: what is being written, what is to come, then what is on the site. */
export async function readBlogList(
	db: Database,
	{ text, state, rows }: BlogSearch,
	now = new Date()
): Promise<{ rows: BlogRow[]; more: boolean; total: number }> {
	const coming = gt(blogPost.publishedAt, now);
	const isOf = {
		draft: isNull(blogPost.publishedAt),
		scheduled: coming,
		published: lte(blogPost.publishedAt, now)
	};
	const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
	const said = db
		.select({ one: sql`1` })
		.from(blogText)
		.where(
			and(
				eq(blogText.blogPostId, blogPost.id),
				isHere,
				or(ilike(blogText.title, like), ilike(blogText.body, like))
			)
		);
	const changed = sql<Date>`greatest(${blogPost.createdAt}, ${blogPost.editedAt}, (
		select max(${blogText.editedAt}) from ${blogText} where ${blogText.blogPostId} = ${blogPost.id}
	))`.mapWith(blogPost.createdAt);
	const found = await db
		.select({
			id: blogPost.id,
			kind: blogPost.kind,
			publishedAt: blogPost.publishedAt,
			changed
		})
		.from(blogPost)
		.where(and(isThere, state && isOf[state], text ? exists(said) : undefined))
		.orderBy(
			sql`case when ${blogPost.publishedAt} is null then 0 when ${coming} then 1 else 2 end`,
			// The next one to come first, and everything else from the newest.
			asc(sql`case when ${coming} then ${blogPost.publishedAt} end`),
			desc(sql`coalesce(${blogPost.publishedAt}, ${changed})`),
			desc(blogPost.id)
		)
		.limit(rows + 1);
	const shown = found.slice(0, rows);
	const texts = await db
		.select({ id: blogText.blogPostId, language: blogText.language, title: blogText.title })
		.from(blogText)
		.where(
			and(
				inArray(
					blogText.blogPostId,
					shown.map(({ id }) => id)
				),
				isHere
			)
		);
	return {
		rows: shown.map(({ id, kind, publishedAt, changed }) => {
			const its = texts.filter((one) => one.id === id);
			return {
				id,
				kind,
				title: its.find(({ language }) => language === FIRST_LANGUAGE)?.title ?? '',
				state: stateOf(publishedAt, now),
				at: publishedAt ?? changed,
				languages: LOCALES.filter((one) => its.some(({ language }) => language === one))
			};
		}),
		more: found.length > rows,
		total: await db.$count(blogPost, isThere)
	};
}

/** A new draft. One that they started and left empty is as good as new. */
export async function addBlogPost(
	db: Database,
	by: { id: string },
	now = new Date()
): Promise<number> {
	return db.transaction(async (step) => {
		await eraseRemoved(step, now);
		const [empty] = await step
			.select({ id: blogPost.id })
			.from(blogPost)
			.innerJoin(blogText, eq(blogText.blogPostId, blogPost.id))
			.where(
				and(
					eq(blogPost.madeBy, by.id),
					isThere,
					isNull(blogPost.publishedAt),
					isNull(blogPost.editedAt),
					isNull(blogPost.coverId)
				)
			)
			.groupBy(blogPost.id)
			.having(sql`count(${blogText.editedAt}) = 0 and count(*) = 1`)
			.limit(1);
		if (empty) return empty.id;
		const [made] = await step
			.insert(blogPost)
			.values({ madeBy: by.id, authorId: by.id, createdAt: now })
			.returning({ id: blogPost.id });
		if (!made) throw new Error('No post was made');
		await step.insert(blogText).values({ blogPostId: made.id, language: FIRST_LANGUAGE });
		return made.id;
	});
}

/** A post as both steps show it. */
export async function readBlogPost(
	db: Database,
	id: number,
	now = new Date()
): Promise<BlogPage | undefined> {
	const [post] = await db
		.select()
		.from(blogPost)
		.where(and(eq(blogPost.id, id), isThere));
	if (!post) return undefined;
	const texts = await db
		.select()
		.from(blogText)
		.where(and(eq(blogText.blogPostId, id), isHere));
	const versions = LOCALES.flatMap((language) => {
		const text = texts.find((one) => one.language === language);
		if (!text) return [];
		const { count, minutes } = lengthOf(text.body, language);
		return [{ language, length: count, minutes, whole: isWhole(text) }];
	});
	return {
		id,
		title: texts.find((one) => one.language === FIRST_LANGUAGE)?.title ?? '',
		kind: post.kind,
		state: stateOf(post.publishedAt, now),
		publishedAt: post.publishedAt,
		versions
	};
}

const isWhole = ({ title, body }: { title: string; body: string }) => title !== '' && body !== '';

/** The pictures that were added to a post. */
export const readBlogPictures = (db: Database, id: number): Promise<PictureRow[]> =>
	readPictureRows(db, eq(picture.blogPostId, id));

/** What the first step shows. */
export async function readBlogText(
	db: Database,
	id: number,
	language: Locale
): Promise<BlogText | undefined> {
	const [found] = await db
		.select()
		.from(blogText)
		.where(and(isIn(id, language), isHere));
	if (!found) return undefined;
	return { language, title: found.title, body: found.body, version: versionOf(found) };
}

/** What the second step shows. */
export async function readBlogSettings(
	db: Database,
	id: number,
	now = new Date()
): Promise<
	| (Omit<BlogSettings, 'slug'> & {
			/** The one it has, or would have today. */
			slug: string;
			ownSlug: boolean;
			/** It was published once: its address stays. */
			slugStays: boolean;
			/** The name of the author. None for the team. */
			authorName: string | undefined;
			cover: PictureRow | undefined;
			version: string;
	  })
	| undefined
> {
	const [found] = await db
		.select({ post: blogPost, author: person.username })
		.from(blogPost)
		.leftJoin(person, eq(person.id, blogPost.authorId))
		.where(and(eq(blogPost.id, id), isThere));
	if (!found) return undefined;
	const { post, author } = found;
	const texts = await db
		.select()
		.from(blogText)
		.where(and(eq(blogText.blogPostId, id), isHere));
	const title = texts.find((one) => one.language === FIRST_LANGUAGE)?.title ?? '';
	const [cover] = post.coverId ? await readPictureRows(db, eq(picture.id, post.coverId)) : [];
	return {
		kind: post.kind,
		tags: post.tags,
		author: post.authorId ?? undefined,
		authorName: author ?? undefined,
		free: post.free,
		slug: post.slug ?? slugFor(dayOf(post.publishedAt ?? now), title),
		ownSlug: post.ownSlug,
		slugStays: slugStays(post, now),
		coverSays: post.coverSays,
		cover,
		summaries: Object.fromEntries(texts.map(({ language, summary }) => [language, summary])),
		version: versionOf(post)
	};
}

const slugStays = ({ wasOut, publishedAt }: Post, now: Date) =>
	wasOut || stateOf(publishedAt, now) === 'published';

/** The roles that write the blog. */
async function writers(db: Database): Promise<Role[]> {
	const choices = await readChoices(db);
	return ROLES.filter((role) => rightsOf(role, choices).includes('blog'));
}

/** Those who can be shown as the author: whoever can write a post, oneself first. */
export async function readBlogAuthors(db: Database, me: string): Promise<BlogAuthor[]> {
	const isMe = sql<boolean>`${eq(person.id, me)}`;
	return db
		.select({ id: person.id, username: person.username, me: isMe })
		.from(person)
		.where(inArray(person.role, await writers(db)))
		.orderBy(desc(isMe), asc(person.username), asc(person.id));
}

/** What the page reads a post with, like the site: only its own pictures are in it. */
export async function readBlogPreview(
	db: Database,
	id: number,
	language: Locale
): Promise<{ title: string; written: ArticleBlock[] } | undefined> {
	const text = await readBlogText(db, id, language);
	if (!text) return undefined;
	const its = (await readBlogPictures(db, id)).map((one) => one.id);
	return {
		title: text.title,
		written: readArticle(text.body).filter((one) => one.kind !== 'picture' || its.includes(one.id))
	};
}

type Saved = { version: string } | BlogRefusal;

/** Saves the title and the text in one language. */
export async function saveBlogText(
	db: Database,
	id: number,
	{ language, title, body, version }: BlogText,
	now = new Date()
): Promise<Saved> {
	return db.transaction(async (step) => {
		const post = await lockPost(step, id);
		const [found] = await step
			.select()
			.from(blogText)
			.where(and(isIn(id, language), isHere));
		if (!post || !found) return 'gone';
		if (versionOf(found) !== version) return 'changed';
		if (found.title === title && found.body === body) return { version };
		// What is on the site, or will be there by itself, never comes to nothing.
		if (post.publishedAt && language === FIRST_LANGUAGE) {
			if (!title) return 'title';
			if (!body) return 'text';
		}
		await step.update(blogText).set({ title, body, editedAt: now }).where(isIn(id, language));
		// The address of one that is to come follows its title.
		if (post.publishedAt && !post.ownSlug && !slugStays(post, now) && title !== found.title) {
			await step
				.update(blogPost)
				.set(await usualAddress(step, post, now))
				.where(eq(blogPost.id, id));
		}
		return { version: now.toISOString() };
	});
}

/** Starts a version in another language. One that was taken out a moment ago comes back. */
export async function addBlogText(
	db: Database,
	id: number,
	language: Locale,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		await eraseRemoved(step, now);
		if (!(await lockPost(step, id))) return false;
		await step
			.insert(blogText)
			.values({ blogPostId: id, language })
			.onConflictDoUpdate({
				target: [blogText.blogPostId, blogText.language],
				set: { removedAt: null }
			});
		return true;
	});
}

export async function removeBlogText(
	db: Database,
	id: number,
	language: Locale,
	now = new Date()
): Promise<boolean> {
	if (language === FIRST_LANGUAGE) return false;
	return db.transaction(async (step) => {
		await eraseRemoved(step, now);
		if (!(await lockPost(step, id))) return false;
		const gone = await step
			.update(blogText)
			.set({ removedAt: now })
			.where(and(isIn(id, language), isHere))
			.returning({ language: blogText.language });
		return gone.length > 0;
	});
}

/** Whether a version that was taken out can still come back. */
export async function isBlogTextRemoved(
	db: Database,
	id: number,
	language: Locale,
	now = new Date()
): Promise<boolean> {
	const recent = gt(blogText.removedAt, new Date(now.getTime() - REMOVED_LASTS));
	return (await db.$count(blogText, and(isIn(id, language), recent))) > 0;
}

/** A new picture, or the number of one it has: none takes the cover out. */
export type NewCover = { made: ReadyPicture } | { id: string };

/** Saves what the second step shows. */
export async function saveBlogSettings(
	db: Database,
	id: number,
	settings: BlogSettings,
	{ version, cover }: { version: string; cover: NewCover },
	now = new Date()
): Promise<{ version: string; cover: string } | BlogRefusal> {
	return db.transaction(async (step) => {
		const post = await lockPost(step, id);
		if (!post) return 'gone';
		if (versionOf(post) !== version) return 'changed';
		const { kind, tags, author, free, coverSays, summaries } = settings;
		const address = await readAddress(step, post, settings.slug, now);
		if (!address) return 'slug';
		const coverId = await readCover(step, post, cover, now);
		const authorId = await readAuthor(step, post, author);
		await step
			.update(blogPost)
			.set({ kind, tags, free, coverSays, coverId, authorId, ...address, editedAt: now })
			.where(eq(blogPost.id, id));
		for (const [language, summary] of Object.entries(summaries) as [Locale, string][]) {
			await step.update(blogText).set({ summary }).where(isIn(id, language));
		}
		return { version: now.toISOString(), cover: coverId ?? '' };
	});
}

/** The one it had stays a moment, for Undo. */
async function readCover(
	db: Database,
	post: Post,
	cover: NewCover,
	now: Date
): Promise<string | null> {
	if ('made' in cover) {
		await tidyPictures(db, post, now);
		const [added] = await db
			.insert(picture)
			.values({ ...cover.made, blogPostId: post.id, place: 0, createdAt: now })
			.returning({ id: picture.id });
		return added?.id ?? null;
	}
	const its = and(eq(picture.id, cover.id), eq(picture.blogPostId, post.id));
	return cover.id && (await db.$count(picture, its)) > 0 ? cover.id : null;
}

/** What becomes of the address of a post. Nothing when another post has the one that was typed. */
async function readAddress(
	db: Database,
	post: Post,
	typed: string | undefined,
	now: Date
): Promise<Partial<Pick<Post, 'slug' | 'ownSlug'>> | undefined> {
	if (typed === undefined || typed === post.slug || slugStays(post, now)) return {};
	if (typed === '') return { ...(await usualAddress(db, post, now)), ownSlug: false };
	return (await isTaken(db, post.id, typed)) ? undefined : { slug: typed, ownSlug: true };
}

/** From its day and its title. A draft has none yet: it gets it when it is published. */
async function usualAddress(
	db: Database,
	{ id, publishedAt }: Post,
	now: Date
): Promise<Pick<Post, 'slug'>> {
	if (!publishedAt || publishedAt <= now) return { slug: null };
	return { slug: await freeSlug(db, id, slugFor(dayOf(publishedAt), await readTitle(db, id))) };
}

/** Nobody is shown as the author because a form said so. */
async function readAuthor(
	db: Database,
	post: Post,
	id: string | undefined
): Promise<string | null> {
	if (!id || id === post.authorId) return id ?? null;
	const may = and(eq(person.id, id), inArray(person.role, await writers(db)));
	return (await db.$count(person, may)) > 0 ? id : null;
}

const isTaken = async (db: Database, id: number, slug: string) =>
	(await db.$count(blogPost, and(eq(blogPost.slug, slug), ne(blogPost.id, id)))) > 0;

/** Adds a picture for the text, and gives its number. */
export async function addBlogPicture(
	db: Database,
	id: number,
	made: ReadyPicture,
	now = new Date()
): Promise<{ id: string } | 'gone' | 'pictures'> {
	return db.transaction(async (step) => {
		const post = await lockPost(step, id);
		if (!post) return 'gone';
		const place = await tidyPictures(step, post, now);
		if (place >= MOST_BLOG_PICTURES) return 'pictures';
		const [added] = await step
			.insert(picture)
			.values({ ...made, blogPostId: id, place, createdAt: now })
			.returning({ id: picture.id });
		return added ?? 'gone';
	});
}

/** Those that a post has no more make room. Gives how many stay. */
async function tidyPictures(db: Database, { id, coverId }: Post, now: Date): Promise<number> {
	const texts = await db
		.select({ body: blogText.body })
		.from(blogText)
		.where(eq(blogText.blogPostId, id));
	const its = await db
		.select({ id: picture.id, createdAt: picture.createdAt })
		.from(picture)
		.where(eq(picture.blogPostId, id));
	// Taken out a moment ago, one can still come back with Undo.
	const late = new Date(now.getTime() - REMOVED_LASTS);
	const unused = its.filter(
		(one) =>
			one.id !== coverId && one.createdAt < late && !texts.some(({ body }) => body.includes(one.id))
	);
	if (unused.length > 0) {
		const ids = unused.map((one) => one.id);
		await db.delete(picture).where(inArray(picture.id, ids));
	}
	return its.length - unused.length;
}

/** Puts a post on the site now, or at that moment: nothing more has to run then. */
export async function publishBlogPost(
	db: Database,
	by: { id: string },
	id: number,
	at: Date | undefined,
	now = new Date()
): Promise<'done' | BlogRefusal> {
	return db.transaction(async (step) => {
		const post = await lockPost(step, id);
		// Someone else did it meanwhile.
		if (!post || stateOf(post.publishedAt, now) === 'published') return post ? 'changed' : 'gone';
		const text = await readBlogText(step, id, FIRST_LANGUAGE);
		if (!text?.title) return 'title';
		if (!text.body) return 'text';
		if (at && at <= now) return 'past';
		const publishedAt = at ?? now;
		if (post.publishedAt?.getTime() === publishedAt.getTime()) return 'done';
		const keeps = post.wasOut || (post.ownSlug && post.slug);
		const slug = keeps
			? post.slug
			: await freeSlug(step, id, slugFor(dayOf(publishedAt), text.title));
		await step.update(blogPost).set({ publishedAt, slug }).where(eq(blogPost.id, id));
		await keepIt(step, by, id, at ? 'scheduled' : 'published', now);
		return 'done';
	});
}

/** This address, or the next one that no other post has. */
async function freeSlug(db: Database, id: number, slug: string): Promise<string> {
	for (let turn = 1; ; turn += 1) {
		const one = turn === 1 ? slug : `${slug}-${String(turn)}`;
		if (!(await isTaken(db, id, one))) return one;
	}
}

/** Takes a post off the site, or cancels one that is to come: it is a draft again. */
export async function unpublishBlogPost(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const post = await lockPost(step, id);
		if (!post?.publishedAt) return false;
		const wasOut = slugStays(post, now);
		const slug = wasOut || post.ownSlug ? post.slug : null;
		await step.update(blogPost).set({ publishedAt: null, wasOut, slug }).where(eq(blogPost.id, id));
		const isOut = stateOf(post.publishedAt, now) === 'published';
		await keepIt(step, by, id, isOut ? 'taken-off' : 'cancelled', now);
		return true;
	});
}

/** Deletes a draft. What is on the site is taken off it first. */
export async function removeBlogPost(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		await eraseRemoved(step, now);
		const post = await lockPost(step, id);
		if (!post || post.publishedAt) return false;
		await step
			.update(blogPost)
			.set({ removedAt: now, removedBy: by.id })
			.where(eq(blogPost.id, id));
		await keepIt(step, by, id, 'deleted', now);
		return true;
	});
}

/** What this person deleted a moment ago, and can still put back. */
const justRemoved = (me: string, id: number, now: Date) =>
	and(
		eq(blogPost.id, id),
		eq(blogPost.removedBy, me),
		gt(blogPost.removedAt, new Date(now.getTime() - REMOVED_LASTS))
	);

export async function readRemovedBlogPost(
	db: Database,
	me: string,
	id: number,
	now = new Date()
): Promise<{ id: number; title: string } | undefined> {
	if ((await db.$count(blogPost, justRemoved(me, id, now))) === 0) return undefined;
	return { id, title: await readTitle(db, id) };
}

export async function putBlogPostBack(
	db: Database,
	by: { id: string },
	id: number,
	now = new Date()
): Promise<boolean> {
	return db.transaction(async (step) => {
		const back = await step
			.update(blogPost)
			.set({ removedAt: null, removedBy: null })
			.where(justRemoved(by.id, id, now))
			.returning({ id: blogPost.id });
		if (back.length === 0) return false;
		// The log keeps its line, and says that it was undone.
		await step
			.update(change)
			.set({ after: 'back' })
			.where(
				and(eq(change.what, 'blog'), eq(change.before, String(id)), eq(change.after, 'deleted'))
			);
		return true;
	});
}

/** What someone wrote for the blog, for them to keep. Nothing for who never did. */
export async function collectBlog(db: Database, me: string, site: string) {
	const posts = await db
		.select()
		.from(blogPost)
		.where(and(or(eq(blogPost.madeBy, me), eq(blogPost.authorId, me)), isThere))
		.orderBy(asc(blogPost.id));
	if (posts.length === 0) return undefined;
	const ids = posts.map(({ id }) => id);
	const texts = await db
		.select()
		.from(blogText)
		.where(and(inArray(blogText.blogPostId, ids), isHere));
	const pictures = await db
		.select({ id: picture.id, blogPostId: picture.blogPostId })
		.from(picture)
		.where(inArray(picture.blogPostId, ids))
		.orderBy(asc(picture.place));
	return posts.map((post) => ({
		kind: post.kind,
		address: `${site}/blog/${String(post.id)}`,
		addressOnTheSite: post.slug,
		startedOn: post.createdAt,
		publishedOn: post.publishedAt,
		shownAsAuthor: post.authorId === me,
		tags: post.tags,
		texts: texts
			.filter((one) => one.blogPostId === post.id)
			.map(({ language, title, summary, body, editedAt }) => ({
				language,
				title,
				summary,
				body,
				changedOn: editedAt
			})),
		pictures: pictures
			.filter((one) => one.blogPostId === post.id)
			.map((one) => `${site}/pictures/${one.id}/large`)
	}));
}

/** Before an account is deleted: the drafts they had deleted go with it, the rest stays. */
export async function forgetInBlog(db: Database, me: string): Promise<void> {
	await db.delete(blogPost).where(and(eq(blogPost.madeBy, me), isNotNull(blogPost.removedAt)));
}
