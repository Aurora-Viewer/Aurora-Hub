import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { signInAddress, type Reason } from '../address.ts';
import { can, type Right } from '../roles.ts';
import type { Person } from './sign-in/sessions.ts';

// What a page, an action or an address calls first. Hiding a button is never the protection.

/** Who is asking. A visitor is asked to sign in, then comes back here. */
export function signedIn({ locals, request, url }: RequestEvent, why?: Reason): Person {
	if (locals.person) return locals.person;
	// An action has its own name in the address: come back to its page.
	redirect(303, signInAddress(url.pathname + (request.method === 'GET' ? url.search : ''), why));
}

/** Who is asking, when they have this right. */
export function allowed(event: RequestEvent, right: Right): Person {
	const person = signedIn(event);
	if (!can(person.role, right)) error(403, 'Not one of your rights');
	return person;
}
