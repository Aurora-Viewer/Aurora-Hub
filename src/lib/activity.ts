import type { Kind, Status } from './board.ts';
import type { Role, Switched } from './roles.ts';
import type { SettingName } from './settings.ts';

// The activity log: who did what in the team (docs/SPEC.md, section 7.11).

/** What only the founders change, and what is about someone and not about a post. */
export const CHANGES = ['role', 'right', 'setting', 'github', 'ai', 'photo'] as const;

interface PostNamed {
	id: number;
	kind: Kind;
	title: string;
}

/** One thing someone of the team did. */
export type Deed =
	| { is: 'status'; status: Status; releasedIn: string | null; post: PostNamed }
	| { is: 'update'; post: PostNamed }
	| {
			is: 'publish' | 'reject' | 'not-yet' | 'hide' | 'hide-comment' | 'show-comment';
			post: PostNamed;
			undone: boolean;
	  }
	/** Into the other one, or kept apart from it. */
	| { is: 'merge' | 'separate'; post: PostNamed; other: PostNamed; undone: boolean }
	/** On GitHub: a new one, or one that was there. No number until GitHub made it. */
	| { is: 'issue'; post: PostNamed; number: number | null; made: boolean }
	/** Nobody's name once their account is deleted. */
	| { is: 'role'; username: string | null; before: Role; after: Role }
	/** Removed. */
	| { is: 'photo'; username: string | null }
	| { is: 'right'; role: Role; right: Switched; has: boolean }
	| { is: 'setting'; name: SettingName; before: number; after: number }
	/** The project the hub is connected to, or was. */
	| { is: 'github'; project: string; connected: boolean }
	| { is: 'ai'; connected: boolean };

export interface ActivityRow {
	/** It tells the rows apart. */
	key: string;
	/** Their name, or nothing once their account is deleted. */
	who: string | null;
	at: Date;
	deed: Deed;
}
