import { describe, expect, it } from 'vitest';
import { STATUSES, type Status } from './board.ts';
import { mayMove, readVersion, updatesOf, wayOf, type Step } from './progress.ts';
import { rightsOf, ROLES, type Role } from './roles.ts';

const day = (count: number) => new Date(Date.UTC(2026, 5, count));
let id = 0;
const step = (at: number, status: Status | null, text: string | null = null): Step => ({
	id: ++id,
	status,
	text,
	releasedIn: null,
	mark: null,
	at: day(at),
	mine: false
});

describe('who may change a status', () => {
	const allowed = (role: Role) => {
		const who = { rights: rightsOf(role) };
		return STATUSES.flatMap((from) =>
			STATUSES.filter((to) => mayMove(who, from, to)).map((to) => `${from} ${to}`)
		);
	};

	it.each(['resident', 'tester', 'qa', 'community'] as const)('is not a %s', (role) => {
		expect(allowed(role)).toEqual([]);
		expect(mayMove(undefined, 'new', 'review')).toBe(false);
	});

	it('is a moderator, but not to decide', () => {
		const may = allowed('moderator');
		expect(may).toContain('new review');
		expect(may).toContain('working fixed');
		expect(may).toContain('fixed released');
		for (const decision of ['review planned', 'new working', 'planned review', 'new declined']) {
			expect(may).not.toContain(decision);
		}
	});

	it.each(['developer', 'manager', 'founder'] as const)('is a %s, to decide too', (role) => {
		const may = allowed(role);
		for (const move of ['review planned', 'new fixed', 'planned review', 'working declined']) {
			expect(may).toContain(move);
		}
	});

	it('is nobody for what makes no sense', () => {
		for (const role of ROLES) {
			const may = allowed(role);
			expect(may.filter((move) => move.endsWith(' new'))).toEqual([]);
			expect(may).not.toContain('fixed declined');
			expect(may).not.toContain('released declined');
			expect(may.filter((move) => move.startsWith('declined'))).toEqual(
				may.includes('new declined') ? ['declined review'] : []
			);
		}
	});
});

describe('the version someone types', () => {
	it.each(['0.9.17', ' v0.9.17 ', 'Aurora 0.9.17', 'aurora viewer v0.9.17'])(
		'is read: %s',
		(typed) => {
			expect(readVersion(typed)).toBe('0.9.17');
		}
	);
	it.each(['', 'soon', '1', '0.9.17-beta', '0.9.17 <b>', '99999.1'])('or refused: %s', (typed) => {
		expect(readVersion(typed)).toBeUndefined();
	});
});

describe('the way of a post', () => {
	it('says what is done, what is now and what is next', () => {
		const post = {
			status: 'working',
			createdAt: day(1),
			progress: [step(2, 'review'), step(3, null, 'Soon'), step(4, 'working')]
		} as const;
		expect(wayOf({ ...post, progress: [...post.progress] })).toEqual([
			{ status: 'new', is: 'done', at: day(1) },
			{ status: 'review', is: 'done', at: day(2) },
			// It jumped over that one.
			{ status: 'planned', is: 'done', at: undefined },
			{ status: 'working', is: 'now', at: day(4) },
			{ status: 'fixed', is: 'next', at: undefined },
			{ status: 'released', is: 'next', at: undefined }
		]);
	});

	it('has the newest date of a status it had twice', () => {
		const progress = [step(2, 'review'), step(3, 'declined', 'No'), step(5, 'review')];
		const way = wayOf({ status: 'review', createdAt: day(1), progress });
		expect(way[1]?.at).toEqual(day(5));
	});
});

describe('the updates of the team', () => {
	const found = step(3, null, 'Found it');
	const soon = step(4, null, 'Soon');

	it('show the newest, and keep the others', () => {
		const progress = [step(2, 'working'), found, soon];
		expect(updatesOf({ status: 'working', createdAt: day(1), progress })).toEqual({
			latest: soon,
			earlier: [found]
		});
	});

	it.each(['fixed', 'released', 'declined'] as const)('are old once it is %s', (status) => {
		const progress = [found, step(5, status, 'x')];
		expect(updatesOf({ status, createdAt: day(1), progress })).toEqual({ earlier: [found] });
		const after = step(6, null, 'Look here');
		expect(updatesOf({ status, createdAt: day(1), progress: [...progress, after] }).latest).toBe(
			after
		);
	});
});
