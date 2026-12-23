import { readRowsShown, ROWS_PER_PAGE, type Kind, type PictureRow, type Status } from './board.ts';
import type { Role } from './roles.ts';
import type { Block } from './writing/written.ts';

// The Team feed (docs/SPEC.md, section 7.10), shared by its page and the server.

/** The comments shown under a post before "Show all". */
export const FIRST_COMMENTS = 3;

/** Who wrote something on the wall, as whoever reads it sees them. */
interface Writer {
	/** Their name in Second Life, or nothing once their account is deleted. */
	author: string | null;
	/** Their photo: /photos/[id]. */
	photo: string | null;
	/** Written by the person who reads this. */
	mine: boolean;
	written: Block[];
	/** What they typed, to change it. Empty for anyone else. */
	typed: string;
	createdAt: Date;
	edited: boolean;
	/** They removed it less than an hour ago: only they still get the line, to put it back. */
	removed: boolean;
}

export interface FeedComment extends Writer {
	id: number;
}

/** The problem or the idea that a post of the wall is about. */
export interface LinkedPost {
	id: number;
	kind: Kind;
	title: string;
	status: Status;
	releasedIn: string | null;
}

/** One post of the wall. */
export interface FeedPost extends Writer {
	id: number;
	/** What they do in the team. Nothing when they are not in it any more. */
	role: Role | null;
	pictures: PictureRow[];
	about: LinkedPost | undefined;
	pinned: boolean;
	/** Who likes it, the first one first. */
	likes: string[];
	liked: boolean;
	/** How many there are. Not all of them come with it. */
	comments: number;
	shown: FeedComment[];
}

/** The one thing that is open on the page: a box to write in, or a question. */
export type Open =
	| { what: 'new' }
	/** A comment under a post, a post that is changed, or that is about to be removed. */
	| { what: 'comment' | 'edit' | 'remove'; id: number }
	/** The same for a comment. */
	| { what: 'edit-comment' | 'remove-comment'; id: number };

/** What the page shows. It is all in its address, so Back and a reload keep it. */
export interface FeedPlace {
	rows: number;
	/** Only this post, with all its comments: where the bell leads. */
	post?: number | undefined;
	/** The posts whose comments are all shown. */
	all: number[];
	open?: Open | undefined;
}

const OPENS = ['comment', 'edit', 'remove', 'edit-comment', 'remove-comment'] as const;
const NUMBER = /^[1-9][0-9]{0,8}$/;
const MOST_ALL = 20;

function readOpen(text: string): Open | undefined {
	if (text === 'new') return { what: 'new' };
	const [, name, id] = /^([a-z-]+)-([1-9][0-9]{0,8})$/.exec(text) ?? [];
	const what = OPENS.find((one) => one === name);
	return what && { what, id: Number(id) };
}

/** Reads the address of the page. Whatever is odd in it is left out, never an error. */
export function readFeedPlace(params: Pick<URLSearchParams, 'get'>): FeedPlace {
	const post = params.get('post') ?? '';
	const all = (params.get('all') ?? '').split('.').filter((one) => NUMBER.test(one));
	return {
		rows: readRowsShown(params),
		post: NUMBER.test(post) ? Number(post) : undefined,
		all: [...new Set(all.map(Number))].slice(-MOST_ALL),
		open: readOpen(params.get('open') ?? '')
	};
}

/** The end of its address, without what is already so. */
export function writeFeedPlace({ rows, post, all, open }: Partial<FeedPlace>): string {
	const params = new URLSearchParams();
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	if (post) params.set('post', String(post));
	if (all?.length) params.set('all', all.slice(-MOST_ALL).join('.'));
	if (open) params.set('open', open.what === 'new' ? 'new' : `${open.what}-${String(open.id)}`);
	return params.toString();
}

/** What a button of the wall did, for the page to say it. */
export type FeedDone =
	| 'posted'
	| 'commented'
	| 'saved'
	| 'removed'
	| 'back'
	| 'liked'
	| 'unliked'
	| 'pinned'
	| 'unpinned';

/** Why it did nothing. What was typed comes back with it, and what was open stays open. */
export type FeedRefused = { text?: string; about?: string; open?: Open } & (
	| { why: 'empty' | 'long' | 'pictures' | 'failed' }
	/** Someone removed it meanwhile, or it is not theirs. */
	| { why: 'gone' }
	/** No problem and no idea has that number. */
	| { why: 'about' }
	| { why: 'picture'; name: string }
	| { why: 'too-many'; minutes: number }
);

export type FeedAnswer = { done: FeedDone; id?: number } | FeedRefused;
