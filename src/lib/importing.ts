import {
	BLOG_KINDS,
	FIRST_LANGUAGE,
	LONGEST_DESCRIPTION,
	MOST_BLOG_PICTURES,
	slugOf
} from './blog.ts';
import { KINDS, readTyped, SOURCES, STATUSES, type Source } from './board.ts';
import { LOCALES } from './i18n/index.ts';
import type { Brought, BroughtArticle, BroughtComment, BroughtPost } from './import.ts';
import { readViewer } from './viewer.ts';

// Reads what the import brings, field by field. The page does it to say what is in a folder, and the
// server does it again: it believes no browser.

/** How many posts leave together, and about how heavy they are: 73 requests for 1,830 posts. */
export const POSTS_IN_A_PART = 25;
export const HEAVY_PART = 1_000_000;
/** What the server takes: one post alone can be heavier than that. */
export const HEAVIEST_PART = 8_000_000;

/** The longest title and the longest text that GitHub takes: longer than what the forms here do. */
export const LONGEST_BROUGHT_TITLE = 256;
export const LONGEST_BROUGHT = 65_536;
/** Of one text: people cannot add that many here. */
export const MOST_BROUGHT_PICTURES = 40;
const MOST_BROUGHT_COMMENTS = 2500;
const MOST_POSTS = 50_000;
const LONGEST_BROUGHT_SUMMARY = 1000;
const MOST_VOTES = 1_000_000;
/** An address has a post of the hub by the same digits: src/params.ts. */
const LAST_NUMBER = 999_999_999;
/** Neither Fider nor GitHub was there before. */
const FIRST_DAY = Date.UTC(2008, 0, 1);
const HOUR = 60 * 60 * 1000;

/** Why a post does not come. "failed" is when the hub could not keep it. */
export type NotBrought =
	| 'unreadable'
	/** Not planned, and nobody says why. */
	| 'no-reason'
	| 'long'
	| 'date'
	| 'pictures'
	| 'failed';

/** A picture that the hub does not have yet, by its place in a post or in one of its comments. */
export interface Lacking {
	comment?: number;
	place: number;
}

/** What became of a post that was sent. */
export type Arrived =
	{ is: 'new' | 'changed' | 'same'; lacks: Lacking[] } | { is: 'refused'; why: NotBrought };

/** What became of an article. One that is here already stays as it is, except for a picture it lacks. */
export type ArticleArrived =
	| { is: 'new' | 'same'; lacks: { file: string; cover: boolean }[] }
	| { is: 'refused'; why: NotBrought };

/** What taking it all back did: how many posts went, are left to remove, and stay. */
export interface TakenBack {
	gone: number;
	left: number;
	stay: number;
}

class NotLikeThis extends Error {
	readonly why: NotBrought;
	constructor(why: NotBrought) {
		super(why);
		this.why = why;
	}
}

function fail(why: NotBrought = 'unreadable'): never {
	throw new NotLikeThis(why);
}

type Fields = Record<string, unknown>;

const readFields = (given: unknown): Fields =>
	typeof given === 'object' && given && !Array.isArray(given) ? (given as Fields) : fail();

function readList(given: unknown, most: number, why?: NotBrought): unknown[] {
	if (!Array.isArray(given)) fail();
	return given.length > most ? fail(why) : given;
}

function readText(given: unknown, longest = LONGEST_BROUGHT): string {
	if (typeof given !== 'string') fail();
	// Half an emoji is no letter: the database would keep something else than what was sent.
	const text = readTyped(given.toWellFormed());
	return text.length > longest ? fail('long') : text;
}

/** A text that a post can do without. */
const readMore = (given: unknown): string => (given === undefined ? '' : readText(given));

function readNumber(given: unknown, least: number, most: number): number {
	if (typeof given !== 'number' || !Number.isInteger(given)) fail();
	return given < least || given > most ? fail() : given;
}

const readFlag = (given: unknown): boolean => (typeof given === 'boolean' ? given : fail());

const readOne = <One extends string>(all: readonly One[], given: unknown): One =>
	all.find((one) => one === given) ?? fail();

function readDate(given: unknown, now: Date): string {
	const at = typeof given === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/.test(given);
	const date = new Date(at ? given : NaN);
	if (Number.isNaN(date.getTime())) fail();
	// The clocks of two servers are never the same.
	const isLikely = date.getTime() >= FIRST_DAY && date.getTime() <= now.getTime() + HOUR;
	return isLikely ? date.toISOString() : fail('date');
}

/** The names of files, never a way to another folder. */
const readPictures = (given: unknown): string[] =>
	readList(given, MOST_BROUGHT_PICTURES, 'pictures').map((name) =>
		typeof name === 'string' && /^\w[\w.-]{0,99}\.(webp|jpe?g|png)$/i.test(name) ? name : fail()
	);

/** The account that wrote it, if the board says it. */
const readAccount = (given: unknown): { account?: number } =>
	given === undefined ? {} : { account: readNumber(given, 1, Number.MAX_SAFE_INTEGER) };

function readComment(given: unknown, now: Date): BroughtComment {
	const one = readFields(given);
	const [body, pictures] = [readText(one.body), readPictures(one.pictures)];
	if (!body && pictures.length === 0) fail();
	return {
		number: readNumber(one.number, 1, Number.MAX_SAFE_INTEGER),
		at: readDate(one.at, now),
		body,
		team: readFlag(one.team),
		...readAccount(one.account),
		pictures
	};
}

function readPost(given: unknown, now: Date): BroughtPost {
	const one = readFields(given);
	const status = readOne(STATUSES, one.status);
	const title = readText(one.title).replace(/\s+/g, ' ');
	if (!title) fail();
	if (title.length > LONGEST_BROUGHT_TITLE) fail('long');
	const said = one.said === undefined ? undefined : readFields(one.said);
	const why = said && { text: readText(said.text), at: readDate(said.at, now) };
	if (status === 'declined' && !why?.text) fail('no-reason');
	const comments = readList(one.comments, MOST_BROUGHT_COMMENTS, 'long').map((comment) =>
		readComment(comment, now)
	);
	if (new Set(comments.map(({ number }) => number)).size < comments.length) fail();
	return {
		source: readOne(SOURCES, one.source),
		number: readNumber(one.number, 1, LAST_NUMBER),
		kind: readOne(KINDS, one.kind),
		status,
		title,
		body: readText(one.body),
		steps: readMore(one.steps),
		// Never the place where someone was.
		viewer: readViewer(readMore(one.viewer)),
		why: readMore(one.why),
		at: readDate(one.at, now),
		votes: readNumber(one.votes, 0, MOST_VOTES),
		team: readFlag(one.team),
		...readAccount(one.account),
		...(why && { said: why }),
		pictures: readPictures(one.pictures),
		comments
	};
}

/** The pictures of an article are lines of their own: "![what it shows](picture:file.webp)". */
const PICTURE_LINE = /^(!\[(?:\\.|[^\\\]\n])*\]\(picture:)([^()\n]*)(\)[ \t]*)$/gm;

/** The same text with something else in the place of each file. */
export const withPictures = (body: string, place: (file: string) => string): string =>
	body.replace(
		PICTURE_LINE,
		(_, before: string, file: string, after: string) => before + place(file) + after
	);

function readArticle(given: unknown, now: Date): BroughtArticle {
	const one = readFields(given);
	const slug = readText(one.slug);
	if (!slug || slug !== slugOf(slug)) fail();
	const pictures = readPictures(one.pictures);
	const cover = one.cover === undefined ? undefined : readFields(one.cover);
	const covers = cover ? readPictures([cover.file]) : [];
	if (new Set([...pictures, ...covers]).size > MOST_BLOG_PICTURES) fail('pictures');
	const texts = readList(one.texts, LOCALES.length).map((text) => {
		const its = readFields(text);
		const [title, summary] = [its.title, its.summary].map((words) =>
			readText(words, LONGEST_BROUGHT_SUMMARY).replace(/\s+/g, ' ')
		);
		const body = readText(its.body);
		if (!title || !body) fail();
		if (title.length > LONGEST_BROUGHT_TITLE) fail('long');
		// A picture that nobody sends would never be there.
		withPictures(body, (name) => (pictures.includes(name) ? name : fail()));
		return { language: readOne(LOCALES, its.language), title, summary: summary ?? '', body };
	});
	const languages = new Set(texts.map(({ language }) => language));
	if (languages.size < texts.length || !languages.has(FIRST_LANGUAGE)) fail();
	return {
		slug,
		kind: readOne(BLOG_KINDS, one.kind),
		at: readDate(one.at, now),
		free: readFlag(one.free),
		...(cover && {
			cover: { file: covers[0] ?? '', says: readText(cover.says, LONGEST_DESCRIPTION) }
		}),
		texts,
		pictures
	};
}

function attempt<Read>(read: () => Read): { read: Read } | { refused: NotBrought } {
	try {
		return { read: read() };
	} catch (reason) {
		if (reason instanceof NotLikeThis) return { refused: reason.why };
		throw reason;
	}
}

/** One post, or why it cannot come. */
export const readBroughtPost = (given: unknown, now: Date) => attempt(() => readPost(given, now));

/** One article, or why it cannot come. */
export const readBroughtArticle = (given: unknown, now: Date) =>
	attempt(() => readArticle(given, now));

/** The project of the issues. Nothing when it is not written like one. */
export const readProject = (given: unknown): string | undefined =>
	typeof given === 'string' && /^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(given) ? given : undefined;

/** Which one it is: the board and its number there, or the address of an article. */
export interface Named {
	source?: Source;
	number?: number;
	slug?: string;
}

/** One that does not come, and why. */
export type Refused = Named & { why: NotBrought };

/** What tells one that cannot be read from the others, as far as it can be read. */
function nameOf(given: unknown): Named {
	const { source, number, slug } = (typeof given === 'object' && given ? given : {}) as Fields;
	const known = SOURCES.find((one) => one === source);
	return {
		...(known && { source: known }),
		...(Number.isInteger(number) && { number: Number(number) }),
		...(typeof slug === 'string' && { slug: slug.slice(0, 100) })
	};
}

/** What posts.json has: what can come, and the rest. Nothing when it is something else. */
export function readBrought(
	text: string,
	now: Date
): (Brought & { refused: Refused[] }) | undefined {
	let given: unknown;
	try {
		given = JSON.parse(text);
	} catch {
		return undefined;
	}
	const { project: named, posts, articles = [] } = (given ?? {}) as Fields;
	const project = readProject(named);
	if (!project || !Array.isArray(posts) || posts.length > MOST_POSTS || !Array.isArray(articles)) {
		return undefined;
	}
	const refused: Refused[] = [];
	const readAll = <Read>(
		all: unknown[],
		read: (one: unknown, now: Date) => { read: Read } | { refused: NotBrought }
	) =>
		all.flatMap((one) => {
			const its = read(one, now);
			if ('read' in its) return [its.read];
			refused.push({ ...nameOf(one), why: its.refused });
			return [];
		});
	return {
		project,
		posts: readAll(posts, readBroughtPost),
		articles: readAll(articles, readBroughtArticle),
		refused
	};
}

/** The posts in parts of a few, none of them heavy, unless one post alone is. */
export function cutInParts(posts: BroughtPost[]): BroughtPost[][] {
	const parts: BroughtPost[][] = [];
	let heavy = 0;
	for (const one of posts) {
		const weight = JSON.stringify(one).length;
		const last = parts.at(-1);
		if (last && last.length < POSTS_IN_A_PART && heavy + weight <= HEAVY_PART) {
			last.push(one);
			heavy += weight;
		} else {
			parts.push([one]);
			heavy = weight;
		}
	}
	return parts;
}
