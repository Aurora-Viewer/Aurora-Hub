import type { Kind, Status } from './board.ts';
import type { PullNews } from './pulls.ts';

// The bell of the header (docs/SPEC.md, section 10), shared by the pages and the server.

/** What is new on a post, for the person who reads it. */
export type News =
	/** The team refused to publish their post. */
	| { what: 'rejected' }
	/** The team hid their post: nobody else sees it any more. */
	| { what: 'hidden' }
	/** Someone gave them the post to work on. */
	| { what: 'assigned' }
	/** What they work on matters most, and why when someone said it. */
	| { what: 'highlighted'; why: string | null }
	/** The team asks everyone something. */
	| { what: 'question' }
	| { what: 'status'; status: Status; releasedIn: string | null; why: string | null }
	/** Testers can try it. */
	| { what: 'beta' }
	/** Another post, theirs or one they follow, is part of this one now. */
	| { what: 'merged'; title: string }
	/** Their post waited, and everyone can see it now. */
	| { what: 'published' }
	/** The team said that their answer helped. */
	| { what: 'helped' }
	/** The team says how it goes. */
	| { what: 'update'; text: string }
	/** Someone answered their question. */
	| { what: 'answer'; by: string | null; more: number };

/** One line of the bell: one post, however much happened to it. */
export interface BellRow {
	/** The post. */
	id: number;
	kind: Kind;
	title: string;
	/** When its newest news came. */
	at: Date;
	unread: boolean;
	/** What changed since they last looked, the most important first. */
	news: News[];
}

/** One line about a private request. */
export interface RequestNews {
	kind: 'request';
	id: number;
	/** Its subject. */
	title: string;
	at: Date;
	unread: boolean;
	/** The team did, for whoever wrote it. Or they did, for who has it in the team. */
	what: 'answered' | 'replied';
	/** Whoever wrote it. */
	by: string;
}

/** One line about a post of the team's wall. */
export interface FeedNews {
	kind: 'feed';
	id: number;
	/** How it starts. Empty when it is a picture without a word. */
	title: string;
	at: Date;
	unread: boolean;
	/** Someone wrote under their post, or wrote their name. */
	what: 'commented' | 'named';
	/** Who did. Nobody's name once their account is deleted. */
	by: string | null;
}

/** What is new on a task, for who has it, wrote it or is named in it. */
export type TaskWhat =
	/** Someone gave it to them. */
	| { what: 'assigned' }
	| { what: 'highlighted'; why: string | null }
	/** The last one to write their name in a comment. */
	| { what: 'named'; by: string | null }
	/** The last one to say something else, and how many of these comments they did not read. */
	| { what: 'commented'; by: string | null; count: number };

/** One line about a task, however much happened to it. */
export interface TaskNews {
	kind: 'task';
	id: number;
	title: string;
	at: Date;
	unread: boolean;
	/** The most important first. */
	news: TaskWhat[];
}

/** One line about a test. */
export interface TestNews {
	kind: 'test';
	id: number;
	title: string;
	at: Date;
	unread: boolean;
	/**
	 * It asks for them, or asks again because its steps changed. And for whoever wrote it: someone failed,
	 * or everyone passed.
	 */
	what: 'asked' | 'again' | 'failed' | 'passed';
	/** Who failed. Nobody's name once their account is deleted. */
	by: string | null;
}

export type BellLine = BellRow | RequestNews | PullNews | TaskNews | FeedNews | TestNews;

export const MOST_ROWS_IN_BELL = 30;

/** The name of what the bell shows, to read it again: src/routes/+layout.server.ts. */
export const BELL = 'hub:bell';
