import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	can,
	isSwitchedOn,
	isTeam,
	NEEDS,
	rightsOf,
	ROLES,
	SWITCHED_ROLES,
	SWITCHES,
	type Right,
	type Role
} from './roles.ts';

/** The columns and the lines of the table of docs/SPEC.md. */
const COLUMNS: Role[] = ['tester', 'qa', 'moderator', 'community', 'developer', 'manager'];
const LINES: Record<string, Right> = {
	'Test bench': 'test-bench',
	'Team calendar': 'calendar',
	'Releases and GitHub activity': 'releases',
	'Crash reports': 'crashes',
	'Moderation queue': 'moderation',
	'Private requests': 'requests',
	'Merge duplicates': 'merge-duplicates',
	'Change a post’s status and labels': 'change-posts',
	'Link a post to GitHub': 'link-github',
	'Approve problems, approve ideas': 'approve-posts',
	'Assign work to others, highlight': 'assign',
	'Manage tasks, see the archive': 'tasks',
	'Set task priority': 'task-priority',
	'Manage epics': 'epics',
	'Manage labels': 'labels-and-epics',
	'Create tests and choose testers': 'create-tests',
	'Answer pull request reviews': 'answer-reviews',
	'Blog & News: draft, publish, delete': 'blog',
	'Write through the API': 'write-api'
};

const may = (role: Role, right: Right) => can({ rights: rightsOf(role) }, right);

describe('the rights', () => {
	const spec = readFileSync('docs/SPEC.md', 'utf8').replaceAll("'", '’');
	const table = /^\| Right \|.*\n\|[-|]+\n((?:\|.*\n)+)/m.exec(spec)?.[1] ?? '';
	const lines = table
		.trim()
		.split('\n')
		.map((line) => line.split('|').map((cell) => cell.trim()))
		.map(([, name = '', ...cells]) => ({ name, cells: cells.slice(0, COLUMNS.length) }))
		// A switch of the project manager's, not a right of a role (7.2).
		.filter(({ name }) => name !== 'Take work yourself');

	it.each(lines)('of “$name” are those of docs/SPEC.md', ({ name, cells }) => {
		if (name === 'Settings; Members & roles') {
			for (const right of ['settings', 'members'] as const) {
				expect(ROLES.filter((role) => may(role, right))).toEqual(['founder']);
			}
			return;
		}
		const right = LINES[name];
		if (!right) throw new Error('A line that this test does not know');
		const having = COLUMNS.filter((_, index) => cells[index] !== '–');
		expect(ROLES.filter((role) => may(role, right))).toEqual([...having, 'founder']);
	});

	it('are all in that table', () => {
		expect(lines).toHaveLength(Object.keys(LINES).length + 1);
	});

	it('are none for a visitor and for a resident', () => {
		for (const right of [...Object.values(LINES), 'settings', 'members'] as const) {
			expect(can(undefined, right)).toBe(false);
			expect(may('resident', right)).toBe(false);
		}
	});
});

describe('a right a founder switched', () => {
	const off = { role: 'moderator', right: 'moderation', has: false } as const;

	it('counts for that role only', () => {
		const choices = [{ role: 'community', right: 'change-posts', has: true } as const];
		expect(rightsOf('community', choices)).toContain('change-posts');
		expect(rightsOf('qa', choices)).toEqual(rightsOf('qa'));
	});

	it('takes along those that need it, and gives them back', () => {
		expect(rightsOf('moderator')).toEqual(
			expect.arrayContaining(['moderation', 'merge-duplicates'])
		);
		const left = rightsOf('moderator', [off]);
		expect(left).not.toContain('moderation');
		expect(left).not.toContain('merge-duplicates');
		expect(left).toContain('change-posts');
		expect(isSwitchedOn('moderator', 'merge-duplicates', [off])).toBe(true);
	});

	it('never changes a founder', () => {
		const choices = [...SWITCHES.moderating, ...SWITCHES.posts].map((right) => ({
			role: 'founder' as const,
			right,
			has: false
		}));
		expect(rightsOf('founder', choices)).toEqual(rightsOf('founder'));
		expect(SWITCHED_ROLES).toEqual(['qa', 'moderator', 'community', 'developer', 'manager']);
	});

	it('that needs another one has its switch right after it', () => {
		for (const rights of Object.values(SWITCHES)) {
			for (const right of rights as readonly Right[]) {
				const needed = NEEDS[right];
				if (needed) expect(rights.slice(0, rights.indexOf(right as never))).toContain(needed);
			}
		}
	});
});

it('a tester is a volunteer, not the team', () => {
	expect(ROLES.filter((role) => !isTeam(role))).toEqual(['resident', 'tester']);
	expect(isTeam(undefined)).toBe(false);
});
