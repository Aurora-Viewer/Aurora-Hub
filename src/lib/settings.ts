import type { AiCame } from './ai.ts';
import type { GitHubCame } from './github.ts';

// What founders set for the whole hub (docs/SPEC.md, section 7.11), shared by the pages and the
// server. A setting is here once what it changes exists.

/** Each with what it is until a founder changes it, and what they can choose. */
export const SETTINGS = {
	/** 1 while residents only read: before the hub opens, or during a maintenance. */
	'read-only': { usual: 0, choices: [0, 1] },
	/** The first posts of an account younger than this wait, when it has no payment info on file. */
	'hold-days': { usual: 7, choices: [0, 1, 3, 7, 14, 30] },
	/** The most posts one person has waiting. */
	'most-waiting': { usual: 3, choices: [1, 2, 3, 5, 10] },
	/** The most posts one person writes in an hour. */
	'posts-an-hour': { usual: 10, choices: [3, 5, 10, 20, 50] },
	/** The votes that make the queue ask whether the team will do it. */
	'votes-ready': { usual: 10, choices: [5, 10, 20, 50, 100] },
	/** The most the AI costs in a month, in dollars. */
	'ai-dollars': { usual: 20, choices: [5, 10, 20, 50, 100] },
	/** How many months a crash report is kept. */
	'crash-months': { usual: 6, choices: [1, 3, 6, 12, 24] }
} as const;

/** Why someone cannot write for now: the hub is read-only, or a moderator blocked them. */
export type Stopped = 'read-only' | 'blocked';

export type SettingName = keyof typeof SETTINGS;
export const SETTING_NAMES = Object.keys(SETTINGS) as SettingName[];
export type Settings = Record<SettingName, number>;
/** Those about posts. The others are beside what they are about. */
export const POST_SETTINGS = ['hold-days', 'most-waiting', 'posts-an-hour', 'votes-ready'] as const;

/** What the last button of the settings did, or why it did not. */
export type HubAnswer =
	| { saved: { name: SettingName; before: number; after: number }; undone: boolean }
	/** The message that tries the login object. */
	| { test: 'sent' | 'silent' }
	/** GitHub, or the question "Disconnect" asks first. */
	| { github: GitHubCame }
	/** The AI, and its question. */
	| { ai: AiCame }
	| { ask: 'github' | 'ai' | 'compare' }
	/** The AI compares the posts from before the hub, or stops. */
	| { compare: 'started' | 'stopped' }
	/** The bugfix freeze, as src/lib/labels.ts writes it, and what goes on meanwhile. */
	| { freeze: { before: string; after: string }; undone: boolean }
	| { everyWeek: boolean }
	/** Residents only read, or write again. */
	| { readOnly: boolean }
	| { allowed: number }
	| { why: 'failed' };

/** One of the choices of a setting, as a form or the database has it. */
export function readChoice(name: SettingName, value: string): number | undefined {
	return SETTINGS[name].choices.find((choice) => String(choice) === value);
}
