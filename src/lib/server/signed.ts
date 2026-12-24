import type { Signed, Source } from '../board.ts';
import { isTeam, type Role } from '../roles.ts';

// Who signs a post or a comment. What the import brought has no author until the account that wrote it
// on GitHub is linked: the team signs its own, and the rest says which board it was on.

/** What a query reads of it, joined to its author. */
export interface Written {
	role: Role | null;
	byTeam: boolean;
}

/** The team wrote it, here or on a board before the hub: a moderator does not decide about it. */
export const isFromTeam = ({ role, byTeam }: Written): boolean =>
	byTeam || isTeam(role ?? undefined);

export const signedBy = (
	one: Written & { author: string | null; source: Source | null }
): Signed & { fromTeam: boolean } => ({
	author: one.author,
	origin: one.author === null ? (one.byTeam ? 'team' : one.source) : null,
	fromTeam: isFromTeam(one)
});
