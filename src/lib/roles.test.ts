import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { can, isTeam, ROLES, type Right, type Role } from './roles.ts';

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
	'Set task priority': 'priorities',
	'Manage labels, manage epics': 'labels-and-epics',
	'Create tests and choose testers': 'create-tests',
	'Answer pull request reviews': 'answer-reviews',
	'Blog & News: draft, publish, delete': 'blog',
	'Write through the API': 'write-api'
};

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
				expect(ROLES.filter((role) => can(role, right))).toEqual(['founder']);
			}
			return;
		}
		const right = LINES[name];
		if (!right) throw new Error('A line that this test does not know');
		const having = COLUMNS.filter((_, index) => cells[index] !== '–');
		expect(ROLES.filter((role) => can(role, right))).toEqual([...having, 'founder']);
	});

	it('are all in that table', () => {
		expect(lines).toHaveLength(Object.keys(LINES).length + 1);
	});

	it('are none for a visitor and for a resident', () => {
		for (const right of [...Object.values(LINES), 'settings', 'members'] as const) {
			expect(can(undefined, right)).toBe(false);
			expect(can('resident', right)).toBe(false);
		}
	});
});

it('a tester is a volunteer, not the team', () => {
	expect(ROLES.filter((role) => !isTeam(role))).toEqual(['resident', 'tester']);
	expect(isTeam(undefined)).toBe(false);
});
