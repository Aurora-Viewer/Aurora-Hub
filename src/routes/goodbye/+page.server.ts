import { redirect } from '@sveltejs/kit';
import { goodbyeCookie } from '#lib/server/cookies.ts';
import type { PageServerLoad } from './$types';

/** After an account is deleted, and for a moment only. */
export const load: PageServerLoad = ({ cookies, locals }) => {
	if (locals.person || !goodbyeCookie.read(cookies)) redirect(303, '/');
};
