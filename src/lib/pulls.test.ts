import { describe, expect, it } from 'vitest';
import { inOrder, isWaiting, mayAsk, stepOf, type Pull } from './pulls.ts';

const at = (hour: number) => new Date(Date.UTC(2026, 11, 22, hour));
const pull: Pull = {
	number: 1,
	title: 'One',
	state: 'open',
	draft: false,
	queued: false,
	conflict: false,
	checks: 'passed',
	labels: ['chat'],
	head: 'b',
	locked: false,
	asked: undefined,
	review: undefined,
	endedAt: null
};
const step = (some: Partial<Pull>) => stepOf({ ...pull, ...some });
const asked = { at: at(10), message: null };
const said = (what: 'approved' | 'changes' | 'comment', hour: number, head = 'b') => ({
	review: { what, by: 'someone', text: null, at: at(hour), head }
});

describe('where a pull request is', () => {
	it('goes from ready to merged', () => {
		expect(step({})).toBe('ready');
		expect(step({ asked })).toBe('waiting');
		expect(step({ asked, ...said('approved', 11) })).toBe('approved');
		expect(step({ asked, ...said('approved', 11), queued: true })).toBe('queued');
		expect(step({ asked, state: 'merged' })).toBe('merged');
		expect(step({ asked, state: 'closed' })).toBe('closed');
	});

	it('comes back to its author with changes to make, once', () => {
		expect(step({ asked, ...said('changes', 11) })).toBe('unchanged');
		expect(step({ asked, ...said('changes', 11, 'a') })).toBe('again');
		expect(step({ asked, ...said('changes', 9, 'a') })).toBe('waiting');
		expect(step({ asked, ...said('comment', 11) })).toBe('answered');
	});

	it('is held back by what its author has to do first', () => {
		expect(step({ draft: true, labels: ['on-hold'] })).toBe('draft');
		expect(step({ labels: ['chat', 'needs-description'] })).toBe('description');
		expect(step({ labels: ['waiting-for-slot'] })).toBe('slot');
		expect(step({ labels: ['on-hold'], asked })).toBe('hold');
		expect(step({ conflict: true, asked })).toBe('conflict');
		expect(step({ checks: 'failed', asked })).toBe('checks');
		// Somebody of the team may have to start them.
		expect(step({ checks: 'none' })).toBe('ready');
		expect(step({ checks: 'running' })).toBe('ready');
	});

	it('can be shown to the team when nothing is missing', () => {
		expect((['ready', 'again', 'answered'] as const).every(mayAsk)).toBe(true);
		expect((['checks', 'unchanged', 'waiting', 'approved', 'draft'] as const).some(mayAsk)).toBe(
			false
		);
	});

	it('waits for the team until it answers', () => {
		expect(isWaiting({ ...pull, asked })).toBe(true);
		expect(isWaiting({ ...pull, asked, ...said('comment', 11) })).toBe(false);
		expect(isWaiting({ ...pull, asked, state: 'merged' })).toBe(false);
		expect(isWaiting(pull)).toBe(false);
	});

	it('comes first when its author has something to do', () => {
		const some = [
			{ number: 1, step: 'merged' },
			{ number: 2, step: 'ready' },
			{ number: 3, step: 'waiting' },
			{ number: 4, step: 'ready' },
			{ number: 5, step: 'checks' }
		] as const;
		expect(inOrder([...some]).map(({ number }) => number)).toEqual([5, 4, 2, 3, 1]);
	});
});
