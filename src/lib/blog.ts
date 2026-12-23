import { LONGEST_SEARCH, readRowsShown, readTyped, ROWS_PER_PAGE } from './board.ts';
import { LOCALES, type Locale } from './i18n/index.ts';

// The blog and the news of Aurora's site, shared by the pages and the server (docs/SPEC.md, section 7.9).

/** The long posts, and the short ones that say what happened. */
export const BLOG_KINDS = ['blog', 'news'] as const;
export type BlogKind = (typeof BLOG_KINDS)[number];

export const BLOG_STATES = ['draft', 'scheduled', 'published'] as const;
export type BlogState = (typeof BLOG_STATES)[number];

/** Where a post is. A scheduled one is published by itself, once its time has come. */
export function stateOf(publishedAt: Date | null, now: Date): BlogState {
	if (!publishedAt) return 'draft';
	return publishedAt > now ? 'scheduled' : 'published';
}

/** Every post has one in English, for who reads the site in a language that has none. */
export const FIRST_LANGUAGE: Locale = 'en';
export const OTHER_LANGUAGES = LOCALES.filter((one) => one !== FIRST_LANGUAGE);

export const readLanguage = (typed: string | null): Locale | undefined =>
	LOCALES.find((one) => one === typed);

/** The lists of the site show it under the title. */
export const LONGEST_SUMMARY = 300;
/** Ten times a post of the hub. */
export const LONGEST_ARTICLE = 60_000;
/** Of one post, with those that were taken out of its text a moment ago. */
export const MOST_BLOG_PICTURES = 40;
/** What a picture shows, for who cannot see it. */
export const LONGEST_DESCRIPTION = 300;
export const MOST_TAGS = 5;
export const LONGEST_TAG = 30;
export const LONGEST_SLUG = 80;

/** What an address can have of some words: "Café & version 0.9.16" gives "cafe-version-0-9-16". */
export function slugOf(words: string): string {
	const found =
		words
			.normalize('NFKD')
			.replace(/[\p{M}'’]/gu, '')
			.toLowerCase()
			.match(/[a-z0-9]+/g) ?? [];
	let slug = '';
	for (const word of found) {
		const longer = slug ? `${slug}-${word}` : word;
		if (longer.length > LONGEST_SLUG) break;
		slug = longer;
	}
	return slug;
}

/** The address of a post that got no other one: its day, then its title. */
export const slugFor = (day: string, title: string): string => slugOf(`${day} ${title}`);

/** The tags that were typed, one by one or with commas between them. */
export function readTags(typed: string[]): string[] {
	const tags: string[] = [];
	for (const one of typed.flatMap((all) => all.split(/[,、，]/))) {
		const tag = readTyped(one.replace(/\s+/g, ' ')).replace(/^#+\s*/, '');
		const known = tags.some((each) => each.toLowerCase() === tag.toLowerCase());
		if (tag && !known) tags.push(tag.slice(0, LONGEST_TAG).trim());
	}
	return tags.slice(0, MOST_TAGS);
}

/** How long a text is: in words, or in characters where no space is between the words. */
export function lengthOf(text: string, language: Locale): { count: number; minutes: number } {
	const read = text
		.replace(/!\[[^\n]*\]\(picture:[^)]*\)/g, ' ')
		.replace(/\]\([^)\s]*\)/g, '] ')
		.replace(/https?:\/\/\S+/g, ' link ');
	const isJapanese = language === 'ja';
	const count = (read.match(isJapanese ? /[\p{L}\p{N}]/gu : /[\p{L}\p{N}][^\s]*/gu) ?? []).length;
	return { count, minutes: Math.max(1, Math.round(count / (isJapanese ? 500 : 200))) };
}

/** One line of the list. */
export interface BlogRow {
	id: number;
	/** In English. Empty until it has one. */
	title: string;
	kind: BlogKind;
	state: BlogState;
	/** Published, or to come. When it last changed, for a draft. */
	at: Date;
	languages: Locale[];
}

/** What the page of a post says of it, whatever the step. */
export interface BlogPage {
	id: number;
	/** In English. */
	title: string;
	kind: BlogKind;
	state: BlogState;
	publishedAt: Date | null;
	/** English first. */
	versions: BlogVersion[];
}

/** A post in one language. */
export interface BlogVersion {
	language: Locale;
	length: number;
	minutes: number;
	/** It has a title and a text: the site has it once the post is published. */
	whole: boolean;
}

/** What the first step changes. */
export interface BlogText {
	language: Locale;
	title: string;
	/** Markdown. */
	body: string;
	/** What it was when it was read: someone else can change it meanwhile. */
	version: string;
}

/** What the second step changes. */
export interface BlogSettings {
	kind: BlogKind;
	tags: string[];
	/** The number of a person, or nothing for the team. */
	author: string | undefined;
	free: boolean;
	/** The address someone wrote: empty to make it from the title again. None when nobody touched it. */
	slug: string | undefined;
	/** What the cover shows. */
	coverSays: string;
	summaries: Partial<Record<Locale, string>>;
}

/** The menu of the authors: src/lib/server/blog/posts.ts. */
export interface BlogAuthor {
	id: string;
	username: string;
	me: boolean;
}

export type BlogRefusal =
	/** Someone else changed it meanwhile, or it is gone. */
	| 'changed'
	| 'gone'
	/** What is on the site has a title and a text. */
	| 'title'
	| 'text'
	| 'long'
	/** Another post has this address. */
	| 'slug'
	| 'day'
	| 'time'
	| 'past'
	/** Too many pictures in this post. */
	| 'pictures'
	/** One that cannot be read. */
	| 'picture'
	| 'too-many';

export interface BlogSearch {
	text: string;
	/** Only those. */
	state: BlogState | undefined;
	rows: number;
}

type Params = Pick<URLSearchParams, 'get'>;

/** Reads the address of the list. Whatever is odd in it becomes the default. */
export function readBlogSearch(params: Params): BlogSearch {
	return {
		text: readTyped(params.get('q') ?? '').slice(0, LONGEST_SEARCH),
		state: BLOG_STATES.find((known) => known === params.get('state')),
		rows: readRowsShown(params)
	};
}

export function writeBlogSearch({ text, state, rows }: Partial<BlogSearch>): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	if (state) params.set('state', state);
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	return params.toString();
}
