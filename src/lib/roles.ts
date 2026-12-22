// Who may do what (docs/SPEC.md, section 4). The pages use it to show the right buttons; the server
// asks the same table again before it does anything.

/** In order. A visitor has no account, so no role. */
export const ROLES = [
	'resident',
	'tester',
	'qa',
	'moderator',
	'community',
	'developer',
	'manager',
	'founder'
] as const;
export type Role = (typeof ROLES)[number];

/** Who has each right, before the founders change it. A founder has them all. */
const RIGHTS = {
	'test-bench': ['tester', 'qa', 'developer', 'manager'],
	calendar: ['qa', 'moderator', 'community', 'developer', 'manager'],
	releases: ['qa', 'moderator', 'developer', 'manager'],
	crashes: ['developer', 'manager'],
	moderation: ['moderator', 'community', 'developer', 'manager'],
	requests: ['moderator', 'community', 'manager'],
	'merge-duplicates': ['moderator', 'developer', 'manager'],
	'change-posts': ['moderator', 'developer', 'manager'],
	'link-github': ['developer', 'manager'],
	'approve-posts': ['developer', 'manager'],
	assign: ['manager'],
	tasks: ['developer', 'manager'],
	priorities: ['manager'],
	'labels-and-epics': ['manager'],
	'create-tests': ['manager'],
	'answer-reviews': ['manager'],
	blog: ['community', 'manager'],
	'write-api': ['developer', 'manager'],
	settings: [],
	members: []
} as const satisfies Record<string, readonly Role[]>;
export type Right = keyof typeof RIGHTS;

export function can(role: Role | undefined, right: Right): boolean {
	if (role === 'founder') return true;
	const having: readonly Role[] = RIGHTS[right];
	return role !== undefined && having.includes(role);
}

/** The team sees the team's pages. A tester is a volunteer who gets the betas. */
export function isTeam(role: Role | undefined): boolean {
	return role !== undefined && role !== 'resident' && role !== 'tester';
}
