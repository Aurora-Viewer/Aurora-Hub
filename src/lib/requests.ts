import {
	LONGEST_SEARCH,
	readRowsShown,
	readTyped,
	ROWS_PER_PAGE,
	type PictureRow
} from './board.ts';
import type { Block } from './writing/written.ts';

// Private requests to the team (docs/SPEC.md, section 9), shared by the pages and the server.

/** What a request is about, in the order of the page. */
export const TOPICS = ['question', 'account', 'partnership', 'other'] as const;
export type Topic = (typeof TOPICS)[number];

export const readTopic = (text: string | null): Topic | undefined =>
	TOPICS.find((topic) => topic === text);

/** It waits for the team, the team answered, or it is over. Read from what was said last. */
export type RequestState = 'waiting' | 'answered' | 'closed';

const DAY = 24 * 60 * 60 * 1000;
/** How long whoever wrote a request can reopen it. */
export const REOPEN_LASTS = 30 * DAY;
/** How long a closed one is kept. Then it is erased. */
export const CLOSED_LASTS = 365 * DAY;
/** Requests one person has open at once. */
export const MOST_OPEN = 5;

/** One line of a list. */
export interface RequestRow {
	id: number;
	topic: Topic;
	subject: string;
	/** The first words of what was said last. */
	excerpt: string;
	state: RequestState;
	/** When something was said last, or when it was closed. */
	at: Date;
}

/** Whoever takes care of a request. */
export interface HolderOf {
	/** Their name in Second Life. */
	username: string;
	/** It is the person who reads this. */
	mine: boolean;
}

/** One line of the inbox. */
export interface InboxRow extends RequestRow {
	author: string;
	holder: HolderOf | null;
}

/** What someone said in a request. */
export interface MessageRow {
	id: number;
	/** Their name in Second Life, or nothing once their account is deleted. */
	author: string | null;
	/** Their photo: /photos/[id]. */
	photo: string | null;
	fromTeam: boolean;
	/** For the team only. Whoever wrote the request never gets it. */
	note: boolean;
	/** Written by the person who reads this. */
	mine: boolean;
	written: Block[];
	pictures: PictureRow[];
	createdAt: Date;
}

export interface ClosedRequest {
	at: Date;
	/** Whoever wrote it said that it is solved. If not, the team closed it. */
	solved: boolean;
	/** Until when they can reopen it, while they can. */
	until: Date | undefined;
}

/** A request, as whoever wrote it sees it. */
export interface RequestPage {
	id: number;
	topic: Topic;
	subject: string;
	state: RequestState;
	closed: ClosedRequest | undefined;
	messages: MessageRow[];
}

/** The same one, as the team sees it. */
export interface InboxPage extends RequestPage {
	author: string;
	holder: HolderOf | null;
}

/** What a button of a request did, for the page to say it. */
export type RequestDone =
	| 'sent'
	| 'noted'
	| 'closed'
	| 'reopened'
	/** Someone of the team takes care of it, or leaves it to another one. */
	| 'taken'
	| 'left'
	| 'moved';

/** Why what someone wrote did not go. Their words come back with it, and that they were a note. */
export type MessageRefused = { text?: string; note?: boolean } & (
	| { why: 'empty' | 'long' | 'pictures' | 'changed' | 'read-only' | 'failed' }
	| { why: 'picture'; name: string }
	| { why: 'too-many'; minutes: number }
);

/** What the last button did, or why it did not. */
export type RequestAnswer = { done: RequestDone } | MessageRefused;

/** What the inbox shows: what is open, what this person has, or what is over. */
export const SHOWN = ['open', 'mine', 'closed'] as const;
export type Shown = (typeof SHOWN)[number];

export interface InboxSearch {
	/** What was typed, as shown in the search box. */
	text: string;
	show: Shown;
	rows: number;
}

export const readShown = (text: string | null): Shown =>
	SHOWN.find((shown) => shown === text) ?? 'open';

/** Reads the address of the inbox. Whatever is odd in it is left out, never an error. */
export function readInboxSearch(params: Pick<URLSearchParams, 'get'>): InboxSearch {
	return {
		text: readTyped(params.get('q') ?? '').slice(0, LONGEST_SEARCH),
		show: readShown(params.get('show')),
		rows: readRowsShown(params)
	};
}

/** The end of its address, without what is already so. */
export function writeInboxSearch({ text, show, rows }: Partial<InboxSearch>): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	if (show && show !== 'open') params.set('show', show);
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	return params.toString();
}

/** An answer the team has ready. */
export interface SavedReply {
	id: number;
	name: string;
	text: string;
}

export const LONGEST_REPLY_NAME = 60;
/** What a saved reply calls whoever it is for. */
export const NAME_IN_REPLY = '{name}';

/** A saved reply, for this person. */
export const replyFor = (text: string, username: string): string =>
	text.replaceAll(NAME_IN_REPLY, username);
