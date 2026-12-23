import { LONGEST_SEARCH, readRowsShown, readTyped, ROWS_PER_PAGE } from './board.ts';
import { ROLES, type Role } from './roles.ts';

// The list of members, shared by the page and the server.

/** One line of it. */
export interface MemberRow {
	id: string;
	username: string;
	photo: string | null;
	role: Role;
	/** Their first day on the hub. */
	since: Date;
	posts: number;
	/** They only read until then, or until a moderator says so. */
	blocked: { until: Date | null } | null;
}

export interface MemberSearch {
	/** What was typed, as shown in the search box. */
	text: string;
	/** Everyone, without it. */
	role: Role | undefined;
	rows: number;
}

export const readRole = (text: string | null): Role | undefined =>
	ROLES.find((role) => role === text);

/** Reads the address of the list. Whatever is odd in it is left out, never an error. */
export function readMemberSearch(params: Pick<URLSearchParams, 'get'>): MemberSearch {
	return {
		text: readTyped(params.get('q') ?? '').slice(0, LONGEST_SEARCH),
		role: readRole(params.get('role')),
		rows: readRowsShown(params)
	};
}

/** The end of its address, without what is already so. */
export function writeMemberSearch({ text, role, rows }: Partial<MemberSearch>): string {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	if (role) params.set('role', role);
	if (rows && rows > ROWS_PER_PAGE) params.set('rows', String(rows));
	return params.toString();
}

/** What the last button of the list did, or why it did not. */
export type MemberAnswer =
	| { changed: { id: string; username: string; before: Role; after: Role }; undone: boolean }
	/** Whether they are sure to make this person a founder. */
	| { ask: string }
	| { why: 'gone' | 'locked' | 'failed'; id?: string };
