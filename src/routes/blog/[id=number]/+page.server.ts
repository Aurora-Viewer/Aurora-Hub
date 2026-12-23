import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { blogPostAddress } from '#lib/address.ts';
import {
	BLOG_KINDS,
	FIRST_LANGUAGE,
	LONGEST_ARTICLE,
	LONGEST_DESCRIPTION,
	LONGEST_SUMMARY,
	OTHER_LANGUAGES,
	readLanguage,
	readTags,
	slugOf,
	type BlogRefusal,
	type BlogSettings,
	type BlogText
} from '#lib/blog.ts';
import { HEAVIEST_PICTURE, LONGEST_TITLE, readTyped } from '#lib/board.ts';
import { clockAt, instantOf, readDay, readTime, TEAM_ZONE } from '#lib/days.ts';
import { typed } from '#lib/form.ts';
import { LOCALES, loadMessages } from '#lib/i18n/index.ts';
import {
	addBlogPicture,
	addBlogText,
	isBlogTextRemoved,
	publishBlogPost,
	readBlogAuthors,
	readBlogPictures,
	readBlogPost,
	readBlogPreview,
	readBlogSettings,
	readBlogText,
	removeBlogPost,
	removeBlogText,
	saveBlogSettings,
	saveBlogText,
	unpublishBlogPost
} from '#lib/server/blog/posts.ts';
import { database, type Database } from '#lib/server/db/index.ts';
import { allowed } from '#lib/server/guard.ts';
import { makeAgain, received, type ReadyPicture } from '#lib/server/pictures.ts';
import { readArticle } from '#lib/writing/written.ts';
import type { Actions, PageServerLoad } from './$types';

// A post of the blog, for who writes it. The step and the language are in the address, and so are they
// in the one of each action: without JavaScript, one stays where they were.

const languageOf = ({ url }: { url: URL }) =>
	readLanguage(url.searchParams.get('language')) ?? FIRST_LANGUAGE;

export const load: PageServerLoad = async (event) => {
	const person = allowed(event, 'blog');
	const { params, url } = event;
	const now = new Date();
	const db = await database();
	const post = await readBlogPost(db, params.id, now);
	if (!post) error(404, 'No such post');
	const language = languageOf(event);
	const removed = readLanguage(url.searchParams.get('removed'));
	if (url.searchParams.get('step') === 'publish') {
		const preview = readLanguage(url.searchParams.get('preview'));
		const [settings, authors, read] = await Promise.all([
			readBlogSettings(db, post.id, now),
			readBlogAuthors(db, person.id),
			preview && readBlogPreview(db, post.id, preview)
		]);
		if (!settings) error(404, 'No such post');
		return {
			post,
			now,
			publish: {
				settings,
				authors,
				preview: preview &&
					read && {
						language: preview,
						...read,
						/** What the site says around it, in the same language. */
						around: (await loadMessages(preview)).blog.around
					},
				clock: clockAt(post.publishedAt ?? now, TEAM_ZONE),
				today: clockAt(now, TEAM_ZONE).day,
				ask: readAsk(url.searchParams.get('ask'))
			}
		};
	}
	const [text, pictures, english, canComeBack] = await Promise.all([
		readBlogText(db, post.id, language),
		readBlogPictures(db, post.id),
		language === FIRST_LANGUAGE ? undefined : readBlogText(db, post.id, FIRST_LANGUAGE),
		removed && isBlogTextRemoved(db, post.id, removed, now)
	]);
	// Someone took this version out meanwhile.
	if (!text) redirect(303, blogPostAddress(post.id));
	return {
		post,
		now,
		write: {
			text,
			pictures: pictures.map(({ id }) => id),
			/** What to translate. */
			english: english?.title,
			removed: canComeBack ? removed : undefined
		}
	};
};

const readAsk = (asked: string | null) =>
	(['unpublish', 'remove'] as const).find((one) => one === asked);

const STATUS: Partial<Record<BlogRefusal, number>> = { gone: 404, changed: 409, slug: 409 };

/** Everything the page typed goes back to it, for who has no JavaScript. */
const refuse = <Typed extends object>(why: BlogRefusal, sent?: Typed) =>
	fail(STATUS[why] ?? 400, { why, ...sent });

type Made = { made: ReadyPicture } | { why: 'picture' | 'too-many' };

/** One picture of a form. */
async function readOne(file: File, personId: string): Promise<Made> {
	if (received.take(personId)) return { why: 'too-many' };
	const made =
		file.size <= HEAVIEST_PICTURE
			? await makeAgain(new Uint8Array(await file.arrayBuffer()))
			: undefined;
	return made ? { made } : { why: 'picture' };
}

const filesOf = (form: FormData, field: string) =>
	form.getAll(field).filter((one): one is File => typeof one !== 'string' && one.size > 0);

/** Of a person or of a picture. */
const isNumber = (typed: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(typed);

function readSettings(form: FormData): BlogSettings {
	const author = typed(form, 'author');
	const words = (field: string, most: number) =>
		readTyped(typed(form, field)).replace(/\s+/g, ' ').slice(0, most);
	const [slug, was] = [typed(form, 'slug'), typed(form, 'slug-was')];
	return {
		kind: BLOG_KINDS.find((one) => one === typed(form, 'kind')) ?? 'blog',
		tags: readTags(form.getAll('tag').filter((one) => typeof one === 'string')),
		author: isNumber(author) ? author : undefined,
		free: typed(form, 'free') === 'yes',
		// Nobody touched it, or there is no field for it any more.
		slug: slug === was ? undefined : slugOf(slug),
		coverSays: words('cover-says', LONGEST_DESCRIPTION),
		summaries: Object.fromEntries(
			LOCALES.filter((one) => form.has(`summary-${one}`)).map((one) => [
				one,
				words(`summary-${one}`, LONGEST_SUMMARY)
			])
		)
	};
}

/** What the second step has, whatever button was pressed. */
async function saveSettings(db: Database, event: Event, form: FormData, personId: string) {
	const settings = readSettings(form);
	const [file] = filesOf(form, 'cover');
	const read = file && (await readOne(file, personId));
	if (read && 'why' in read) return read.why;
	const kept = typed(form, 'cover-gone') ? '' : typed(form, 'cover-id');
	return saveBlogSettings(db, event.params.id, settings, {
		version: typed(form, 'version'),
		cover: read ?? { id: isNumber(kept) ? kept : '' }
	});
}

/** Someone else changed it: to write over it, one says which version one has seen. */
const readTheirs = async (db: Database, event: Event, why: BlogRefusal) => ({
	latest: why === 'changed' ? (await readBlogSettings(db, event.params.id))?.version : undefined
});

type Event = RequestEvent<{ id: number }>;

export const actions: Actions = {
	/** The title and the text in one language, saved while one writes. */
	text: async (event) => {
		const person = allowed(event, 'blog');
		const form = await event.request.formData();
		const { id } = event.params;
		const sent: BlogText = {
			language: languageOf(event),
			title: readTyped(typed(form, 'title')).replace(/\s+/g, ' ').slice(0, LONGEST_TITLE),
			body: readTyped(typed(form, 'body')),
			version: typed(form, 'version')
		};
		if (sent.body.length > LONGEST_ARTICLE) return refuse('long', { sent });
		const db = await database();
		// Without JavaScript, the pictures come with the text and go at its end.
		for (const file of filesOf(form, 'picture')) {
			const read = await readOne(file, person.id);
			if ('why' in read) return refuse(read.why, { sent });
			const added = await addBlogPicture(db, id, read.made);
			if (typeof added === 'string') return refuse(added, { sent });
			sent.body += `\n\n![](picture:${added.id})`;
		}
		const saved = await saveBlogText(db, id, sent);
		if (saved === 'changed') {
			const theirs = await readBlogText(db, id, sent.language);
			if (!theirs) return refuse('gone', { sent });
			return refuse(saved, { sent, theirs: { ...theirs, written: readArticle(theirs.body) } });
		}
		return typeof saved === 'string' ? refuse(saved, { sent }) : saved;
	},

	/** One picture of the text, as soon as it is there. */
	picture: async (event) => {
		const person = allowed(event, 'blog');
		const [file] = filesOf(await event.request.formData(), 'picture');
		if (!file) return refuse('picture');
		const read = await readOne(file, person.id);
		if ('why' in read) return refuse(read.why);
		const added = await addBlogPicture(await database(), event.params.id, read.made);
		return typeof added === 'string' ? refuse(added) : { picture: added.id };
	},

	/** Another language, or one that was taken out a moment ago. */
	addText: async (event) => {
		allowed(event, 'blog');
		const { id } = event.params;
		const language = languageOf(event);
		if (!(await addBlogText(await database(), id, language))) return refuse('gone');
		redirect(303, blogPostAddress(id, { language }));
	},

	removeText: async (event) => {
		allowed(event, 'blog');
		const { id } = event.params;
		const language = OTHER_LANGUAGES.find((one) => one === languageOf(event));
		if (!language || !(await removeBlogText(await database(), id, language))) {
			return refuse('gone');
		}
		redirect(303, `/blog/${String(id)}?removed=${language}`);
	},

	/** The second step, saved while one fills it in. */
	settings: async (event) => {
		const person = allowed(event, 'blog');
		const form = await event.request.formData();
		const db = await database();
		const saved = await saveSettings(db, event, form, person.id);
		if (typeof saved !== 'string') return saved;
		return refuse(saved, { typed: readSettings(form), ...(await readTheirs(db, event, saved)) });
	},

	publish: async (event) => {
		const person = allowed(event, 'blog');
		const form = await event.request.formData();
		const [day, time] = [typed(form, 'day'), typed(form, 'time')];
		const sent = { typed: readSettings(form), when: { later: false, day, time } };
		let at: Date | undefined;
		if (typed(form, 'when') === 'later') {
			sent.when.later = true;
			if (!readDay(day)) return refuse('day', sent);
			const hour = readTime(time);
			if (!hour) return refuse('time', sent);
			at = instantOf(day, hour, TEAM_ZONE);
		}
		const db = await database();
		const saved = await saveSettings(db, event, form, person.id);
		if (typeof saved === 'string') {
			return refuse(saved, { ...sent, ...(await readTheirs(db, event, saved)) });
		}
		const done = await publishBlogPost(db, person, event.params.id, at);
		if (done !== 'done') return refuse(done, { ...sent, ...saved });
		return { ...saved, did: at ? ('scheduled' as const) : ('published' as const) };
	},

	/** Off the site, or not to come any more: a draft again. */
	unpublish: async (event) => {
		const person = allowed(event, 'blog');
		const { id } = event.params;
		if (!(await unpublishBlogPost(await database(), person, id))) return refuse('changed');
		redirect(303, blogPostAddress(id, { step: 'publish' }));
	},

	remove: async (event) => {
		const person = allowed(event, 'blog');
		const { id } = event.params;
		if (!(await removeBlogPost(await database(), person, id))) return refuse('changed');
		redirect(303, `/blog?removed=${String(id)}`);
	}
};
