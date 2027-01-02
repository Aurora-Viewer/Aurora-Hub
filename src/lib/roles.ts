// Who may do what (docs/SPEC.md, section 4). The server reads what someone's role opens at each
// request: the pages get it to show the right buttons, and the server asks again before it does
// anything.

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
	'task-priority': ['manager'],
	epics: ['manager'],
	// The list of labels. Its name is from before epics had a right of their own.
	'labels-and-epics': ['manager'],
	'create-tests': ['manager'],
	'answer-reviews': ['manager'],
	blog: ['community', 'manager'],
	'write-api': ['developer', 'manager'],
	// To turn the bugfix freeze on or off, and to start something in spite of it.
	freeze: [],
	settings: [],
	members: []
} as const satisfies Record<string, readonly Role[]>;
export type Right = keyof typeof RIGHTS;
const ALL = Object.keys(RIGHTS) as Right[];

/** Those that are nothing without another one. */
export const NEEDS: Partial<Record<Right, Right>> = {
	// Two posts are compared in the queue.
	'merge-duplicates': 'moderation',
	// To decide is to give a post another status.
	'approve-posts': 'change-posts',
	// The list is behind the labels of a post.
	'labels-and-epics': 'change-posts',
	// Both are about tasks, on their pages.
	'task-priority': 'tasks',
	epics: 'tasks',
	// Whoever writes a test sees what came of it.
	'create-tests': 'test-bench'
};

/** What founders can switch, role by role. A right is here once what it opens exists. */
export const SWITCHES = {
	moderating: ['moderation', 'merge-duplicates', 'requests'],
	posts: ['change-posts', 'approve-posts', 'link-github', 'assign', 'labels-and-epics'],
	tasks: ['tasks', 'task-priority', 'epics'],
	tests: ['test-bench', 'create-tests'],
	planning: ['calendar', 'releases'],
	viewer: ['crashes'],
	agents: ['write-api'],
	site: ['blog']
} as const satisfies Record<string, readonly Right[]>;
export type Switched = (typeof SWITCHES)[keyof typeof SWITCHES][number];

export const TEAM = ROLES.filter((role) => isTeam(role));

/** The roles they can switch them for. A founder keeps everything, so the hub never locks itself. */
export const SWITCHED_ROLES = TEAM.filter((role) => role !== 'founder');

/** A right a role has or not because a founder said so. */
export interface Choice {
	role: Role;
	right: string;
	has: boolean;
}

/** Whether a role has this right by itself, without looking at the one it needs. */
export function isSwitchedOn(role: Role, right: Right, choices: readonly Choice[] = []): boolean {
	const having: readonly Role[] = RIGHTS[right];
	const chosen = choices.find((choice) => choice.role === role && choice.right === right);
	return chosen?.has ?? having.includes(role);
}

/** What a role opens today. */
export function rightsOf(role: Role, choices: readonly Choice[] = []): Right[] {
	if (role === 'founder') return ALL;
	return ALL.filter((right) => {
		const needed = NEEDS[right];
		return isSwitchedOn(role, right, choices) && (!needed || isSwitchedOn(role, needed, choices));
	});
}

/** Someone, with what their role opens. */
export interface Holder {
	rights: readonly Right[];
}

/** A visitor can do none of it. */
export const can = (who: Holder | undefined, right: Right): boolean =>
	who?.rights.includes(right) ?? false;

/** The team sees the team's pages. A tester is a volunteer who gets the betas. */
export function isTeam(role: Role | undefined): boolean {
	return role !== undefined && role !== 'resident' && role !== 'tester';
}

/** Whoever answers for the team: a project manager or a founder. */
export function leads(role: Role): boolean {
	return role === 'manager' || role === 'founder';
}
