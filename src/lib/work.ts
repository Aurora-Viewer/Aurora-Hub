import { isOver } from './progress.ts';
import type { Reader } from './moderation.ts';
import { can, type Role } from './roles.ts';
import { STATUSES, type Kind, type Status } from './board.ts';
import type { TaskRow } from './tasks.ts';

// Who works on a post or a task, and what matters most (docs/SPEC.md, 7.2 and 7.3), shared by the pages
// and the server.

/** What someone can hold: a post, by its number, or a task. */
export type Thing = number | { task: number };

/** What is kept about who holds it. */
export const HOLDS = ['assigned', 'taken', 'let-go', 'unassigned'] as const;
/** What is kept about how much it matters. */
export const HIGHLIGHTS = ['highlighted', 'unhighlighted'] as const;
export const WORK = [...HOLDS, ...HIGHLIGHTS] as const;
export type Work = (typeof WORK)[number];

/** The roles that work on posts and on tasks. */
export const HOLDERS = ['developer', 'manager', 'founder'] as const satisfies readonly Role[];
export const canHold = (role: Role): boolean => HOLDERS.some((one) => one === role);

/** Someone can work on it: it is not done, and the team did not say no. */
export const isToDo = (status: Status) => !isOver(status) && status !== 'declined';
export const TO_DO = STATUSES.filter(isToDo);

/** Who has a page of work: those who do it, and those who give it. */
export const seesWork = (who: Reader | undefined): boolean =>
	who !== undefined && (canHold(who.role) || can(who, 'assign'));

/** "I'll take it". `open` is the switch: developers can take work themselves. */
export const mayTake = (who: Reader, open: boolean): boolean =>
	canHold(who.role) && (open || can(who, 'assign'));

/** The status of a post once someone holds it. One further, as when its issue is assigned on GitHub. */
export function onceHeld(status: Status): Status {
	if (status === 'new') return 'review';
	return status === 'planned' ? 'working' : status;
}

/** Someone work can be given to. */
export interface Worker {
	id: string;
	username: string;
	/** The person who reads this. */
	me: boolean;
	/** How many posts and tasks they hold. */
	holds: number;
}

/** What was marked as important, and why, when someone said it. */
export interface Highlight {
	why: string | null;
}

/** What someone just did, said with its Undo. */
export interface WorkDone {
	id: number;
	what: Work;
	/** Whose work it was about. Nothing once their account is deleted. */
	username: string | null;
	at: Date;
}

/** What the team gets on the page of a post. Residents only get the name of who holds it. */
export interface PostWork {
	/** Who holds it. */
	holder: string | undefined;
	/** The person who reads this holds it. */
	mine: boolean;
	highlight: Highlight | undefined;
	/** "I'll take it", when nobody holds it. */
	mayTake: boolean;
	/** For who gives work. */
	workers: Worker[] | undefined;
	done: WorkDone | undefined;
}

/** A post in "My work". */
export interface PostWorkRow {
	id: number;
	kind: Kind;
	title: string;
	status: Status;
	releasedIn: string | null;
	holder: { id: string; username: string; photo: string | null } | undefined;
	highlight: Highlight | undefined;
	issue: { number: number; address: string } | undefined;
}

/** A task there. */
export type TaskWorkRow = TaskRow & { kind: 'task' };

/** One line of "My work". */
export type WorkRow = PostWorkRow | TaskWorkRow;

/** What the line is about. */
export const thingOf = ({ kind, id }: Pick<WorkRow, 'kind' | 'id'>): Thing =>
	kind === 'task' ? { task: id } : id;
/** How a form names it: its field, and its number. */
export const fieldOf = (thing: Thing) =>
	typeof thing === 'number'
		? ({ name: 'post', id: thing } as const)
		: ({ name: 'task', id: thing.task } as const);
/** Two lines about the same thing, or about two. */
export const isSame = (one: Thing, other: Thing): boolean =>
	typeof one === 'number' || typeof other === 'number' ? one === other : one.task === other.task;

export interface MyWork {
	/** What they hold. Nothing for who only gives work. */
	mine: WorkRow[] | undefined;
	/** What the others hold, and what is being done without a name. */
	team: WorkRow[];
	/** What there is to do and nobody holds, for who can give it or take it. */
	free: { rows: WorkRow[]; more: boolean } | undefined;
}

/** What the last button of "My work" did, or why it did not. */
export type WorkAnswer =
	/** The post or the task as it is now. Nothing is done any more once it is taken back. */
	| { row: WorkRow; workers: Worker[] | undefined; done: WorkDone | undefined }
	| { why: 'changed' | 'late' | 'failed'; about: Thing };
