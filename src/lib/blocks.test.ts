import { expect, it } from 'vitest';
import { readBlocking } from './blocks.ts';
import { mayBlock } from './moderation.ts';
import { LONGEST_REPORT } from './reports.ts';
import { rightsOf, ROLES } from './roles.ts';

it('takes a reason, some words and how long', () => {
	expect(readBlocking('rude', '  Calm down ', '30')).toEqual({
		fault: 'rude',
		words: 'Calm down',
		days: 30
	});
	expect(readBlocking('spam', '', '0')).toEqual({ fault: 'spam', words: undefined, days: 0 });
});

it('is a week unless something else is chosen', () => {
	for (const days of ['', '1', '365', '-1', 'x']) {
		expect(readBlocking('spam', '', days)).toMatchObject({ days: 7 });
	}
});

it('is never without a reason they can read', () => {
	expect(readBlocking('', 'x', '7')).toEqual({ why: 'fault' });
	expect(readBlocking('other', ' ', '7')).toEqual({ why: 'words' });
	expect(readBlocking('rude', 'x'.repeat(LONGEST_REPORT + 1), '7')).toEqual({ why: 'long' });
});

it('is for who moderates, and never for the team nor for oneself', () => {
	const someone = { mine: false, fromTeam: false };
	const may = ROLES.filter((role) => mayBlock({ role, rights: rightsOf(role) }, someone));
	expect(may).toEqual(['moderator', 'community', 'developer', 'manager', 'founder']);
	const founder = { role: 'founder' as const, rights: rightsOf('founder') };
	expect(mayBlock(founder, { ...someone, fromTeam: true })).toBe(false);
	expect(mayBlock(founder, { ...someone, mine: true })).toBe(false);
	expect(mayBlock(undefined, someone)).toBe(false);
});
