import { describe, expect, it } from 'vitest';
import { STATUSES } from './board.ts';
import { rightsOf, ROLES, type Role } from './roles.ts';
import { canHold, isToDo, mayTake, onceHeld, seesWork } from './work.ts';

const who = (role: Role) => ({ role, rights: rightsOf(role) });

describe('who works, and who gives work', () => {
	it('is for developers, project managers and founders', () => {
		expect(ROLES.filter(canHold)).toEqual(['developer', 'manager', 'founder']);
		expect(ROLES.filter((role) => seesWork(who(role)))).toEqual([
			'developer',
			'manager',
			'founder'
		]);
		expect(seesWork(undefined)).toBe(false);
	});

	it('has a page for who only gives work, once a founder says so', () => {
		const giver = {
			role: 'qa',
			rights: rightsOf('qa', [{ role: 'qa', right: 'assign', has: true }])
		};
		expect(seesWork(giver as ReturnType<typeof who>)).toBe(true);
		expect(mayTake(giver as ReturnType<typeof who>, true)).toBe(false);
	});

	it('lets developers take work only while the switch is on', () => {
		const takers = (open: boolean) => ROLES.filter((role) => mayTake(who(role), open));
		expect(takers(false)).toEqual(['manager', 'founder']);
		expect(takers(true)).toEqual(['developer', 'manager', 'founder']);
	});
});

it('is about a post that is not done', () => {
	expect(STATUSES.filter(isToDo)).toEqual(['new', 'review', 'planned', 'working']);
});

it('takes a post one step further, never back', () => {
	expect(STATUSES.map((status) => [status, onceHeld(status)])).toEqual([
		['new', 'review'],
		['review', 'review'],
		['planned', 'working'],
		['working', 'working'],
		['fixed', 'fixed'],
		['released', 'released'],
		['declined', 'declined']
	]);
});
