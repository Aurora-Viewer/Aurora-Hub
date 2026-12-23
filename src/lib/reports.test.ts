import { describe, expect, it } from 'vitest';
import { mayReport } from './moderation.ts';
import { LONGEST_REPORT, readReport } from './reports.ts';
import { rightsOf, type Role } from './roles.ts';

describe('a report', () => {
	it('says what is wrong, and more for who has more', () => {
		expect(readReport('spam', '')).toEqual({ fault: 'spam', words: undefined });
		expect(readReport('rude', '  the last line \r\n')).toEqual({
			fault: 'rude',
			words: 'the last line'
		});
	});

	it('is refused when it says too little or too much', () => {
		expect(readReport('', 'x')).toEqual({ why: 'fault' });
		expect(readReport('made-up', 'x')).toEqual({ why: 'fault' });
		expect(readReport('other', '   ')).toEqual({ why: 'words' });
		expect(readReport('other', 'x')).toEqual({ fault: 'other', words: 'x' });
		expect(readReport('spam', 'x'.repeat(LONGEST_REPORT + 1))).toEqual({ why: 'long' });
		expect(readReport('spam', 'x'.repeat(LONGEST_REPORT))).toMatchObject({ fault: 'spam' });
	});
});

describe('who reports', () => {
	const who = (role: Role) => ({ role, rights: rightsOf(role) });
	const theirs = { mine: false, fromTeam: false };

	it('is whoever is signed in, about what others wrote', () => {
		expect(mayReport(undefined, theirs)).toBe(false);
		expect(mayReport(who('resident'), theirs)).toBe(true);
		expect(mayReport(who('resident'), { mine: true, fromTeam: false })).toBe(false);
		expect(mayReport(who('tester'), theirs)).toBe(true);
	});

	it('is not whoever can hide it themselves', () => {
		expect(mayReport(who('moderator'), theirs)).toBe(false);
		expect(mayReport(who('moderator'), { mine: false, fromTeam: true })).toBe(true);
		expect(mayReport(who('founder'), { mine: false, fromTeam: true })).toBe(false);
	});
});
