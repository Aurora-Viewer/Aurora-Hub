import type { PictureRow } from './board.ts';
import type { MessageRefused } from './requests.ts';
import { can, isTeam, type Holder, type Role } from './roles.ts';
import type { Column, LinkedPost } from './tasks.ts';
import type { Block } from './writing/written.ts';

// The Test bench (docs/SPEC.md, section 7.6), shared by the pages and the server.

/** Whole groups a test can ask, by the role that is in each. */
export const TEST_GROUPS = ['tester', 'qa'] as const;
export type TestGroup = (typeof TEST_GROUPS)[number];

/** What someone says of a test they tried. Blocked: they could not try it. */
export const VERDICTS = ['passed', 'failed', 'blocked'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const readVerdict = (text: string | null): Verdict | undefined =>
	VERDICTS.find((one) => one === text);

export const MOST_STEPS = 20;
export const LONGEST_STEP = 500;
export const LONGEST_BUILD = 60;
export const LONGEST_LINK = 500;

/** Whoever opens the bench. */
export interface Bencher extends Holder {
	id: string;
	role: Role;
}

/** All of them, whoever they ask. A tester, like anyone else, sees the tests that ask for them. */
export const seesAllTests = (who: Pick<Bencher, 'role' | 'rights'> | undefined): boolean =>
	isTeam(who?.role) && can(who, 'test-bench');

/** One thing to do, and what should happen then. The second one can be empty. */
export interface TestStep {
	text: string;
	expect: string;
}

/** One test in a list, wherever it is shown. */
export interface TestRow {
	id: number;
	title: string;
	build: string | null;
	/** "2026-12-24" */
	due: string | null;
	author: string | null;
	closedAt: Date | null;
	/** How many said so, about the steps as they are now. */
	passed: number;
	failed: number;
	blocked: number;
	/** Those asked by name who did not answer yet, and the groups nobody answered for. */
	left: number;
}

/** Someone who is asked, or a whole group, and what they say of the steps as they are now. */
export type Asked = { verdict: Verdict | undefined } & (
	{ person: { id: string; username: string; photo: string | null } } | { group: TestGroup }
);

export interface TestAnswer {
	id: number;
	verdict: Verdict;
	/** Nobody's name once their account is deleted. */
	by: string | null;
	photo: string | null;
	mine: boolean;
	written: Block[];
	/** As they typed it, for them alone to change. */
	typed: string;
	pictures: PictureRow[];
	at: Date;
	/** The steps changed since. */
	earlier: boolean;
}

export interface TestPage {
	id: number;
	title: string;
	steps: TestStep[];
	/** Which steps they are: an answer says which ones it is about. */
	version: string;
	build: string | null;
	link: string | null;
	due: string | null;
	pull: number | null;
	author: string | null;
	createdAt: Date;
	closed: { by: string | null; at: Date } | undefined;
	/** For whoever manages tasks. */
	task: { id: number; title: string; column: Column } | undefined;
	post: LinkedPost | undefined;
	asked: Asked[];
	answers: TestAnswer[];
	mayAnswer: boolean;
	/** Everyone who was asked by name passed, and someone of each group did. */
	good: boolean;
}

/** What is written on the page of a new test, or of one that is changed. */
export interface TestDraft {
	title: string;
	steps: TestStep[];
	build: string;
	link: string;
	due: string;
	/** A task and a post of the hub, by number or by address. */
	task: string;
	post: string;
	groups: TestGroup[];
	/** The people that are ticked. */
	people: string[];
	/** Others, by their names. */
	others: string;
}

/** What is wrong with it. Each one is said under its field. */
export const TEST_WRONGS = [
	'title',
	'steps',
	'step',
	'link',
	'due',
	'task',
	'post',
	'who',
	'others'
] as const;
export type TestWrong = (typeof TEST_WRONGS)[number];

/** Someone the form can ask with a tick. */
export interface Askable {
	id: string;
	username: string;
	role: Role;
}

/**
 * What the form comes back with: what was typed, with what is wrong and the names nobody has, or
 * because someone else changed the test meanwhile. Nothing is wrong when it was only one more step.
 */
export interface TestFormAnswer {
	draft: TestDraft;
	wrong?: TestWrong[] | undefined;
	unknown?: string[] | undefined;
	changed?: boolean | undefined;
}

export const NEW_STEP: TestStep = { text: '', expect: '' };
export const NEW_DRAFT: TestDraft = {
	title: '',
	steps: [NEW_STEP],
	build: '',
	link: '',
	due: '',
	task: '',
	post: '',
	groups: [],
	people: [],
	others: ''
};

/** The names typed in one line: "nova.wren, Milo Fern". */
export const readNames = (text: string): string[] =>
	text
		.split(/[,;\n]/)
		.map((one) => one.trim())
		.filter(Boolean);

/** The day it should be done by is over. */
export const isLate = (due: string | null, now: Date): boolean =>
	!!due && due < now.toISOString().slice(0, 10);

/** Why an answer did not go. What they chose and typed comes back with it. */
export type AnswerRefused = { verdict?: Verdict | undefined } & (
	MessageRefused | { why: 'verdict'; text?: string }
);

/** What the last button on the page of a test did. */
export type TestDid = 'answered' | 'closed' | 'opened' | 'moved' | 'saved';
