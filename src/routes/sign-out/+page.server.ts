import { redirect } from '@sveltejs/kit';
import { readReturn } from '#lib/address.ts';
import { sessionCookie } from '#lib/server/cookies.ts';
import { database } from '#lib/server/db/index.ts';
import { closeSession } from '#lib/server/sign-in/sessions.ts';
import type { Actions, PageServerLoad } from './$types';

// Only a button signs out: a link that did would let another page do it.
export const load: PageServerLoad = () => redirect(303, '/');

export const actions: Actions = {
	default: async ({ cookies, url }) => {
		const token = sessionCookie.read(cookies);
		if (token) await closeSession(await database(), token);
		sessionCookie.forget(cookies);
		redirect(303, readReturn(url.searchParams.get('to'), url.origin));
	}
};
