import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
const { readPostAddress, readReturn, signInAddress } = await import('./address.ts');

const HUB = 'https://hub.example';

describe('coming back after signing in', () => {
	it('goes to the page someone came from, with its search', () => {
		const address = signInAddress('/ideas?q=grey screen', true);
		const params = new URL(address, HUB).searchParams;
		expect(params.get('why')).toBe('vote');
		expect(readReturn(params.get('to'), HUB)).toBe('/ideas?q=grey%20screen');
	});

	it.each([
		'https://elsewhere.example/',
		'//elsewhere.example/',
		'/\\elsewhere.example/',
		'/\t/elsewhere.example/',
		'javascript:alert(1)',
		'problems',
		'',
		null
	])('never leaves the hub (%j)', (to) => {
		expect(readReturn(to, HUB)).toBe('/');
	});

	it('does not come back to the sign-in page itself', () => {
		expect(readReturn('/sign-in?to=/sign-in', HUB)).toBe('/');
		expect(readReturn('/sign-out', HUB)).toBe('/');
	});
});

it('knows the page of a post', () => {
	expect(readPostAddress('/ideas/12')).toEqual({ board: 'ideas', id: 12 });
	for (const other of ['/', '/ideas', '/ideas/0', '/ideas/12/edit', '/help/12', '/ideas/12?q=a']) {
		expect(readPostAddress(other)).toBeUndefined();
	}
});
