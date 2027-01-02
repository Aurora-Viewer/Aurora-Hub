import {
	LONGEST_SEARCH,
	readRowsShown,
	readTyped,
	ROWS_PER_PAGE,
	type Kind,
	type PictureRow,
	type Status
} from './board.ts';
import { can, type Holder } from './roles.ts';
import type { Highlight, WorkDone, Worker } from './work.ts';
import type { Block } from './writing/written.ts';

// The team's own list of work, and the epics that group it (docs/SPEC.md, 7.3 and 7.4), shared by the
// pages and the server. Residents never see any of it.

/** Where a task can be, in the order of the board. "Cancelled" is in the list only. */
export const COLUMNS = ['backlog', 'todo', 'doing', 'check', 'done', 'cancelled'] as const;
export type Column = (typeof COLUMNS)[number];
/** The order of the list: what is being done comes first. */
export const LISTED = ['doing', 'check', 'todo', 'backlog', 'done', 'cancelled'] as const;
/** The columns of the board, and how many tasks each one shows. The list has them all. */
export const BOARD = [
	{ column: 'backlog', shows: 8 },
	{ column: 'todo', shows: 30 },
	{ column: 'doing', shows: 30 },
	{ column: 'check', shows: 30 },
	{ column: 'done', shows: 6 }
] as const satisfies { column: Column; shows: number }[];

/** From the least to the most. Without one, nobody said yet. */
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const readColumn = (text: string): Column | undefined =>
	COLUMNS.find((column) => column === text);
export const readPriority = (text: string): Priority | undefined =>
	PRIORITIES.find((priority) => priority === text);

/** It is over: done, or it will not be done. */
export const isTaskOver = (column: Column) => column === 'done' || column === 'cancelled';

/** Whoever takes a task starts it. Being given one is not starting it. */
export const onceTaken = (column: Column): Column =>
	column === 'backlog' || column === 'todo' ? 'doing' : column;

/** Where a new one starts: what is left to do, or what someone has to check on the grid. */
export const STARTS = ['backlog', 'check'] as const satisfies Column[];
export type Start = (typeof STARTS)[number];

/** The most tasks one can be related to. */
export const MOST_RELATED = 100;
/** The most an agent relates at once. */
export const MOST_TO_RELATE = 20;

/** One task in a list or on the board. */
export interface TaskRow {
	id: number;
	title: string;
	column: Column;
	priority: Priority | null;
	holder: { id: string; username: string; photo: string | null } | undefined;
	highlight: Highlight | undefined;
	/** The names of its labels, from A to Z. */
	labels: string[];
	epic: EpicName | undefined;
	/** How many comments it has. */
	comments: number;
	/** On GitHub, once it has one there. */
	issue: { number: number; address: string } | undefined;
}

export interface EpicName {
	id: number;
	title: string;
}

/** A column of the board, or a part of the list. */
export interface TaskGroup {
	column: Column;
	rows: TaskRow[];
	/** How many there are, shown or not. */
	total: number;
}

/** A post, as a task or an epic names it. */
export interface LinkedPost {
	id: number;
	kind: Kind;
	title: string;
	status: Status;
	releasedIn: string | null;
}

/** What the team half of a post says of the work it is in. */
export interface PostPlan {
	/** What is left first. */
	tasks: TaskRow[];
	epic: EpicName | undefined;
	/** Those it can be put in, for who may. */
	epics: EpicName[];
}

/** What someone did to a task, for its short history. GitHub is one of them. */
export type TaskEvent = { by: string | null; via?: string | null; at: Date } & (
	| { what: 'made' }
	| { what: 'moved'; column: Column }
	| { what: 'assigned' | 'taken' | 'let-go' | 'unassigned'; username: string | null }
);

export interface TaskComment {
	id: number;
	/** Nothing once their account is deleted. */
	author: string | null;
	/** Their agent wrote it: the name of its token. */
	via: string | null;
	photo: string | null;
	/** Written by the person who reads this. */
	mine: boolean;
	written: Block[];
	/** What its author typed, for them only, to change it. */
	typed: string;
	pictures: PictureRow[];
	createdAt: Date;
	edited: boolean;
	/** Theirs, and removed a moment ago: they can still put it back. Nobody else gets it. */
	removed: boolean;
}

/** The last thing this person did to a task, said with its Undo. */
export type TaskDone = { work: WorkDone } | { step: number; column: Column; at: Date };

/** The page of a task. */
export interface TaskPage extends TaskRow {
	written: Block[];
	/** The text as it was typed, to change it. */
	typed: string;
	pictures: PictureRow[];
	/** Which text it is. Someone may have changed it since this page was read. */
	version: string;
	/** Who wrote it. Nothing once their account is deleted. */
	author: string | null;
	createdAt: Date;
	post: LinkedPost | undefined;
	/** The labels it has. */
	has: number[];
	/** The person who reads this holds it. */
	mine: boolean;
	/** "I'll take it", when nobody holds it. */
	mayTake: boolean;
	/** For who gives work. */
	workers: Worker[] | undefined;
	done: TaskDone | undefined;
	said: TaskComment[];
	/** The newest first. */
	history: TaskEvent[];
}

/** What the last button of the board or of the list did, or why it did not. */
export type BoardAnswer =
	| {
			done: 'added' | 'moved' | 'undone' | 'back';
			task: { id: number; title: string; column: Column; step?: number | undefined };
	  }
	/** What was typed, when it was a new one. */
	| { why: 'empty' | 'changed' | 'late' | 'failed'; title?: string };

/** What a button of the page of a task did. What can be taken back is in the page itself. */
export type TaskDid =
	| 'saved'
	| 'worked'
	| 'undone'
	| 'commented'
	| 'removed'
	| 'back'
	| 'issued'
	| 'unlinked'
	| 'related';

/** Why a task does not go with another one: one is gone, they are the same, or one has too many. */
export type NotRelated = 'gone' | 'itself' | 'many';

/** One epic in the list. */
export interface EpicRow extends EpicName {
	owner: { id: string; username: string; photo: string | null } | undefined;
	/** The version it should be in. */
	release: string | null;
	labels: string[];
	highlight: Highlight | undefined;
	/** Of what counts: a cancelled task or an idea that is not planned does not. */
	done: number;
	total: number;
	closedAt: Date | null;
}

/** Something in an epic. */
export type EpicItem = { over: boolean; holder: string | undefined } & (
	({ of: 'task' } & Pick<TaskRow, 'id' | 'title' | 'column'>) | ({ of: 'post' } & LinkedPost)
);

/** A task as one line of an epic, or of the tasks that go together. */
export const taskItem = ({ id, title, column, holder }: TaskRow): EpicItem => ({
	of: 'task',
	id,
	title,
	column,
	over: isTaskOver(column),
	holder: holder?.username
});

/** Something that can be added to an epic, and the one it would leave. */
export type EpicFound = EpicItem & { epic: EpicName | undefined };

export interface EpicPage extends EpicRow {
	goal: string;
	version: string;
	has: number[];
	author: string | null;
	createdAt: Date;
	/** What is left first. */
	items: EpicItem[];
}

/** What a button of the page of an epic did. */
export type EpicAnswer =
	| {
			done: 'saved' | 'closed' | 'opened' | 'highlighted' | 'unhighlighted' | 'issued' | 'unlinked';
	  }
	| { done: 'put' | 'out'; item: { of: EpicItem['of']; id: number; title: string } };

export const LONGEST_GOAL = 300;

/** Whoever manages tasks makes and changes them. How much each one matters is another right. */
export const mayPrioritise = (who: Holder | undefined) => can(who, 'task-priority');

/** What the one menu of the page keeps: who, which column, which label or which epic. */
export type Only =
	{ who: string } | { column: Column } | { label: number } | { epic: number } | undefined;

export interface TaskSearch {
	/** What was typed, as shown in the search box. */
	text: string;
	/** The choice of the menu, as the address says it: "me", "nobody", "check", "label-3", "epic-2". */
	only: string;
	view: 'board' | 'list';
	rows: number;
}

const ONLY =
	/^(?:me|nobody|who-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|(?:label|epic)-[1-9][0-9]{0,8})$/;

/** Reads the address of the tasks. Whatever is odd in it is left out, never an error. */
export function readTaskSearch(params: Pick<URLSearchParams, 'get'>): TaskSearch {
	const only = params.get('only') ?? '';
	const column = readColumn(only);
	return {
		text: readTyped(params.get('q') ?? '').slice(0, LONGEST_SEARCH),
		only: column || ONLY.test(only) ? only : '',
		// One column is a list.
		view: params.get('view') === 'list' || column ? 'list' : 'board',
		rows: readRowsShown(params)
	};
}

/** The end of the address, without what is already so. */
export function writeTaskSearch({ text, only, view, rows }: Partial<TaskSearch>): string {
	const params = new URLSearchParams();
	if (view === 'list') params.set('view', 'list');
	if (text) params.set('q', text);
	if (only) params.set('only', only);
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	return params.toString();
}

/** What the choice of the menu means. */
export function readOnly(only: string): Only {
	const column = readColumn(only);
	if (column) return { column };
	if (only === 'me' || only === 'nobody') return { who: only };
	const [kind, ...rest] = only.split('-');
	const id = rest.join('-');
	if (kind === 'who') return { who: id };
	if (kind === 'label') return { label: Number(id) };
	return kind === 'epic' ? { epic: Number(id) } : undefined;
}

/** How far an epic is, in percent. */
export const percentOf = ({ done, total }: Pick<EpicRow, 'done' | 'total'>): number =>
	total === 0 ? 0 : Math.round((100 * done) / total);
