import type { Kind, Status } from './board.ts';
import type { CrashDecision, CrashName } from './crashes.ts';
import type { DECISIONS } from './moderation.ts';
import type { Role, Switched } from './roles.ts';
import type { SettingName } from './settings.ts';
import type { Column } from './tasks.ts';
import type { Work } from './work.ts';

// The activity log: who did what in the team (docs/SPEC.md, section 7.11).

/** What is changed for the whole hub, and what is about someone and not about a post. */
export const CHANGES = [
	'role',
	'right',
	'setting',
	'github',
	'ai',
	'photo',
	'take-work',
	'freeze',
	'freeze-every-week',
	'label',
	'feed',
	'release',
	'blog',
	'import',
	'archive'
] as const;

/** A label of the team is new, is gone, or can start during a bugfix freeze or no more. */
export const LABEL_CHANGES = ['added', 'removed', 'allowed', 'stopped'] as const;
export type LabelChange = (typeof LABEL_CHANGES)[number];

/** What becomes of a post of the blog. */
export const BLOG_CHANGES = [
	'published',
	'scheduled',
	'cancelled',
	'taken-off',
	'deleted'
] as const;
export type BlogChange = (typeof BLOG_CHANGES)[number];

/** What an import did: posts came, articles came, the posts were removed again, or the old tasks came. */
export const IMPORTED = ['brought', 'articles', 'taken-back', 'archived'] as const;
export type Imported = (typeof IMPORTED)[number];

interface PostNamed {
	id: number;
	kind: Kind;
	title: string;
}

/** A task or a test: its page is there until someone removes it. */
interface TaskNamed {
	id: number;
	title: string;
	removed: boolean;
}

interface EpicNamed {
	id: number;
	title: string;
}

/** A post or a task that someone works on. */
type WorkNamed = { post: PostNamed } | { task: TaskNamed };

/** One thing someone of the team did. */
export type Deed =
	| { is: 'status'; status: Status; releasedIn: string | null; post: PostNamed }
	| { is: 'update'; post: PostNamed }
	| {
			is: Exclude<(typeof DECISIONS)[number], 'merge' | 'separate'>;
			post: PostNamed;
			undone: boolean;
	  }
	/** Into the other one, or kept apart from it. */
	| { is: 'merge' | 'separate'; post: PostNamed; other: PostNamed; undone: boolean }
	/** On GitHub: a new one, or one that was there. No number until GitHub made it. */
	| ({
			is: 'issue';
			number: number | null;
			made: boolean;
			/** During a bugfix freeze, that a founder went past. */
			anyway: boolean;
	  } & (WorkNamed | { epic: EpicNamed }))
	/** Nobody's name once their account is deleted. */
	| { is: 'role'; username: string | null; before: Role; after: Role }
	/** Removed. */
	| { is: 'photo'; username: string | null }
	/** They only read, until a day or until someone says so. */
	| { is: 'blocked'; username: string | null; until: Date | null }
	| { is: 'unblocked'; username: string | null }
	/** What someone else wrote on the wall of the team, removed. */
	| { is: 'feed'; what: 'post' | 'comment'; username: string | null; undone: boolean }
	| { is: 'right'; role: Role; right: Switched; has: boolean }
	| { is: 'setting'; name: SettingName; before: number; after: number }
	/** The project the hub is connected to, or was. */
	| { is: 'github'; project: string; connected: boolean }
	| { is: 'ai'; connected: boolean }
	/** Until a day, or until a founder turns it off. The hub does it by itself too. */
	| { is: 'freeze'; on: boolean; until: Date | null; byItself: boolean }
	| { is: 'freeze-every-week'; on: boolean }
	| { is: 'label'; name: string; did: LabelChange }
	/** Its page is there until someone deletes it. */
	| { is: 'blog'; did: BlogChange; title: string; id: number; deleted: boolean; undone: boolean }
	/** In the calendar. New without a before, gone without an after. */
	| { is: 'release'; before: Date | null; after: Date | null; many: boolean }
	/** How many came or were removed, and how many were brought up to date. */
	| { is: 'import'; did: Imported; count: number; changed: number }
	/** Who works on something, and whose work it was about. */
	| ({ is: Work; username: string | null; undone: boolean } & WorkNamed)
	| { is: 'task-made' | 'task-removed'; task: TaskNamed }
	/** Only once it is over: the small moves are in the history of the task. */
	| { is: 'task-moved'; column: Column; task: TaskNamed; undone: boolean }
	/** Taken out of the archive, once it was done. */
	| { is: 'archive'; number: number; title: string; undone: boolean }
	| { is: 'epic-made' | 'epic-closed'; epic: EpicNamed }
	| { is: 'test-made' | 'test-closed' | 'test-removed'; test: TaskNamed }
	/** Developers can take work themselves, or not any more. */
	| { is: 'take-work'; on: boolean }
	/** What was said about a group of crashes. */
	| {
			is: 'crash';
			what: Exclude<CrashDecision, 'back'>;
			crash: CrashName & { id: number };
			/** The title, or the version. */
			text: string | null;
			/** The problem it was linked to. None when it was let go. */
			problem: number | null;
			undone: boolean;
	  };

export interface ActivityRow {
	/** It tells the rows apart. */
	key: string;
	/** Their name, or nothing once their account is deleted. */
	who: string | null;
	/** Their agent did it for them: the name of its token. */
	via?: string | null;
	at: Date;
	deed: Deed;
}
