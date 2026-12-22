import { isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { rightsOf, type Role } from '../roles.ts';

vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
const { allowed, signedIn } = await import('./guard.ts');

function visit(role?: Role, method = 'GET', path = '/tasks?view=board'): RequestEvent {
	const url = new URL(path, 'https://hub.example');
	return {
		locals: {
			person: role && { id: 'someone', username: 'nova.wren', role, rights: rightsOf(role) }
		},
		request: new Request(url, { method }),
		url
	} as unknown as RequestEvent;
}

function thrown(run: () => unknown): unknown {
	try {
		run();
	} catch (error) {
		return error;
	}
	throw new Error('It went through');
}

describe('a page of the team', () => {
	it('lets in who has the right', () => {
		expect(allowed(visit('developer'), 'tasks').username).toBe('nova.wren');
	});

	it('refuses who does not', () => {
		const error = thrown(() => allowed(visit('resident'), 'tasks'));
		expect(isHttpError(error, 403)).toBe(true);
	});

	it('asks a visitor to sign in, then comes back', () => {
		const error = thrown(() => allowed(visit(), 'tasks'));
		if (!isRedirect(error)) throw error;
		expect(error.location).toBe(`/sign-in?to=${encodeURIComponent('/tasks?view=board')}`);
	});
});

it('an action of a visitor comes back to its page, not to the action', () => {
	const error = thrown(() => signedIn(visit(undefined, 'POST', '/problems/14?/vote')));
	if (!isRedirect(error)) throw error;
	expect(error.location).toBe(`/sign-in?to=${encodeURIComponent('/problems/14')}`);
});
