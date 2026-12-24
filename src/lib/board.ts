import type { Reported } from './reports.ts';
import type { Block } from './writing/written.ts';

// What a list of posts is made of, shared by the pages and the server.

/** The two lists residents see. The word is also the page's address. */
export const BOARDS = ['problems', 'ideas'] as const;
export type Board = (typeof BOARDS)[number];

export const KINDS = ['problem', 'idea'] as const;
export type Kind = (typeof KINDS)[number];

/** The life of a post, in order (docs/DESIGN.md, "Statuses"). */
export const STATUSES = [
	'new',
	'review',
	'planned',
	'working',
	'fixed',
	'released',
	'declined'
] as const;
export type Status = (typeof STATUSES)[number];

/**
 * Why the lists do not have a post: it waits for a moderator, a moderator refused it or hid it later,
 * or another post has its votes and its comments now.
 */
export const HIDDEN = ['held', 'rejected', 'merged'] as const;
export type Hidden = (typeof HIDDEN)[number];

/** The boards before the hub. What was written there came with the import, without a name. */
export const SOURCES = ['fider', 'github'] as const;
export type Source = (typeof SOURCES)[number];

/** Who signs what came with the import: the board it was on, or the team. */
export type Origin = Source | 'team';

/** Whose words a post or a comment is. */
export interface Signed {
	/** Their name in Second Life. */
	author: string | null;
	/** Who signs without one. Nobody does once an account is deleted. */
	origin: Origin | null;
}

export const SORTS = ['popular', 'new', 'fixed'] as const;
export type Sort = (typeof SORTS)[number];

/** One line of a list. */
export interface PostRow {
	id: number;
	kind: Kind;
	title: string;
	excerpt: string;
	status: Status;
	/** The version that has it, once released. */
	releasedIn: string | null;
	/** Why it is not planned. */
	whyNot: string | null;
	votes: number;
	/** The person who reads this said "Me too" or "I want this". */
	voted: boolean;
	comments: number;
	/** Why the lists do not have it: only the list of its author does. */
	hidden: Hidden | null;
	/** When its status last changed, or when the team last said how it goes. */
	changedAt: Date;
}

/** A post that may say the same thing as the one someone is writing. */
export interface SimilarPost extends PostRow {
	/** "Very similar", or else "Maybe related". */
	very: boolean;
	/** The words both have, as this person typed them. */
	shared: string[];
	/** What both say, when the AI found it. */
	why?: string;
}

/** A picture, without the picture: /pictures/[id]/[size] has it. */
export interface PictureRow {
	id: string;
	adult: boolean;
	width: number;
	height: number;
}

/** A picture as it is opened, in a page, and as an adult one shows before the reader asks for it. */
export const PICTURE_SIZES = ['large', 'small', 'blurred'] as const;
export type PictureSize = (typeof PICTURE_SIZES)[number];

/** One comment, as its reader sees it. */
export interface CommentRow extends Signed {
	id: number;
	/** Their agent wrote it: the name of its token. */
	via: string | null;
	/** Their photo: /photos/[id]. */
	photo: string | null;
	fromTeam: boolean;
	written: Block[];
	/** What its author typed, for them only, to change it. */
	typed: string;
	pictures: PictureRow[];
	createdAt: Date;
	edited: boolean;
	/** Written by the person who reads this. */
	mine: boolean;
	/** Theirs, and removed a moment ago: they can still put it back. Nobody else gets it. */
	removed: boolean;
	/** A moderator hid it: nobody else gets it, but its author. */
	hidden: boolean;
	/** The person who reads this hid it a moment ago: showing it again is their Undo. */
	justHid: boolean;
	/** The team said that this answer helped. */
	helped: boolean;
	/** The person who reads this told the moderators about it. */
	reported: Reported | null;
	/** A question from the team: its answers, the oldest first. */
	answers?: CommentRow[];
}

/** Its author can still change it: nobody of the team started on it, and nobody hid it. */
export const isCorrectable = (post: { status: Status; hidden: Hidden | null }): boolean =>
	post.status === 'new' && (post.hidden === null || post.hidden === 'held');

/** What people say under a post. */
export interface PostComments {
	/** The question the team waits an answer for. It comes before the others. */
	pinned: CommentRow | undefined;
	/** The newest ones, in the order they were written. */
	rows: CommentRow[];
	/** There are older ones. */
	older: boolean;
}

/** What a button of a post's page did, for the page to say it. */
export type Done =
	| 'voted'
	| 'unvoted'
	| 'followed'
	| 'unfollowed'
	| 'posted'
	| 'saved'
	| 'removed'
	| 'back'
	/** They just posted it, or added their details to it. */
	| 'created'
	| 'joined'
	/** They changed their own post. */
	| 'corrected'
	/** The team changed the status, posted an update, or took one back. */
	| 'moved'
	| 'updated'
	/** Someone was given it, took it or let it go, or it matters most now, or not any more. */
	| 'worked'
	| 'undone'
	/** The post has an issue on GitHub, or no more. */
	| 'started'
	| 'unlinked'
	/** The team put a label on it, or took one off. */
	| 'labelled'
	/** It is in another epic, or in none. */
	| 'grouped'
	/** The team asked, someone answered, the team said that it helps, or no more. */
	| 'asked'
	| 'answered'
	| 'helped'
	| 'unhelped'
	/** Two posts are two again. */
	| 'unmerged'
	/** A moderator hid the post or a comment, showed it again, or removed someone's photo. */
	| 'hidden'
	| 'published'
	| 'shown'
	| 'photo-removed'
	/** They told the moderators about the post or a comment. */
	| 'reported';
export interface Answer {
	done: Done;
	/** What Undo took back, to write it better. */
	taken?: { status: Status | null; text: string | null };
}

export const LONGEST_COMMENT = 5000;
export const LONGEST_TITLE = 120;
export const LONGEST_BODY = 10_000;
/** How to see a problem too, or why an idea would help. */
export const LONGEST_MORE = 5000;
/** Of one post or one comment. */
export const MOST_PICTURES = 6;
/** One picture, as it is sent. Whoever changes it looks at BODY_SIZE_LIMIT in the Dockerfile. */
export const HEAVIEST_PICTURE = 4_000_000;
/** The longest side of a picture the hub keeps, in pixels. */
export const LARGEST_SIDE = 2560;
/** The newest comments a post shows, and how many more "Show older comments" adds. */
export const COMMENTS_SHOWN = 10;
export const MORE_COMMENTS = 50;
export const MOST_COMMENTS = 1010;

export const ROWS_PER_PAGE = 20;
/** The longest list one address can ask for: "Show more" stops there. */
export const MOST_ROWS = 400;
export const LONGEST_SEARCH = 100;

export function kindOf(board: Board): Kind {
	return board === 'ideas' ? 'idea' : 'problem';
}

export function boardOf(kind: Kind): Board {
	return kind === 'idea' ? 'ideas' : 'problems';
}

export function otherBoard(board: Board): Board {
	return board === 'ideas' ? 'problems' : 'ideas';
}

export interface BoardSearch {
	/** What was typed, as shown in the search box. */
	text: string;
	sort: Sort;
	rows: number;
}

/** What was typed, without the characters nobody types: the database refuses the zero one. */
export function readTyped(text: string): string {
	return (
		text
			.replace(/\r\n?/g, '\n')
			// eslint-disable-next-line no-control-regex -- they are what this removes
			.replace(/[\0-\x08\x0b-\x1f\x7f]/g, '')
			.trim()
	);
}

type Params = Pick<URLSearchParams, 'get'>;

function readRows(asked: string | null, least: number, most: number): number {
	const rows = Number(asked);
	return Number.isInteger(rows) && rows > least ? Math.min(rows, most) : least;
}

/** Reads a list's address. Whatever is odd in it becomes the default, never an error. */
export function readSearch(params: Params): BoardSearch {
	return {
		text: readTyped(params.get('q') ?? '').slice(0, LONGEST_SEARCH),
		sort: SORTS.find((known) => known === params.get('sort')) ?? 'popular',
		rows: readRowsShown(params)
	};
}

/** How many lines the address of a list asks for. */
export function readRowsShown(params: Params): number {
	return readRows(params.get('rows'), ROWS_PER_PAGE, MOST_ROWS);
}

/** How many comments the address of a post asks for. */
export function readCommentsShown(params: Params): number {
	return readRows(params.get('comments'), COMMENTS_SHOWN, MOST_COMMENTS);
}

/** The end of a list's address, without what is already the default. */
export function writeSearch(search: Partial<BoardSearch>): '' | `?${string}` {
	const params = new URLSearchParams();
	if (search.text) params.set('q', search.text);
	if (search.sort && search.sort !== 'popular') params.set('sort', search.sort);
	if (search.rows && search.rows > ROWS_PER_PAGE) params.set('rows', String(search.rows));
	const text = params.toString();
	return text ? `?${text}` : '';
}
